/**
 * Probe the local Ollama OpenAI-compatible endpoint.
 */

import { normalizeLlmBaseUrl, normalizeLlmProviderId } from '../../providers/llm/llmProviders.js';

/**
 * @param {string} baseUrl e.g. http://127.0.0.1:11434/v1
 */
export function modelsUrl(baseUrl) {
  const root = String(baseUrl || '').replace(/\/+$/, '');
  return `${root}/models`;
}

/**
 * Ollama native tags endpoint (from /v1 base → host /api/tags).
 * @param {string} baseUrl
 */
export function ollamaTagsUrl(baseUrl) {
  try {
    const u = new URL(normalizeLlmBaseUrl(baseUrl, 'ollama'));
    u.pathname = '/api/tags';
    u.search = '';
    return u.toString();
  } catch {
    return 'http://127.0.0.1:11434/api/tags';
  }
}

/**
 * @param {unknown} payload
 * @returns {{ id: string, label: string }[]}
 */
export function normalizeModelList(payload) {
  const data = Array.isArray(payload?.data) ? payload.data : [];
  const out = [];
  const seen = new Set();
  for (const row of data) {
    const id = typeof row?.id === 'string' ? row.id.trim()
      : (typeof row?.name === 'string' ? row.name.trim() : '');
    if (!id || seen.has(id)) continue;
    seen.add(id);
    out.push({ id, label: id });
  }
  return out;
}

/**
 * @param {unknown} payload Ollama /api/tags
 */
export function normalizeOllamaTags(payload) {
  const models = Array.isArray(payload?.models) ? payload.models : [];
  const out = [];
  const seen = new Set();
  for (const row of models) {
    const id = typeof row?.name === 'string' ? row.name.trim() : '';
    if (!id || seen.has(id)) continue;
    seen.add(id);
    out.push({ id, label: id });
  }
  return out;
}

/**
 * @param {object} args
 * @param {string} args.provider
 * @param {string} [args.baseUrl]
 * @param {(url: string, init?: RequestInit) => Promise<Response>} [args.fetchImpl]
 * @param {number} [args.timeoutMs]
 */
export async function probeProvider({
  provider,
  baseUrl,
  fetchImpl = globalThis.fetch,
  timeoutMs = 2500,
} = {}) {
  const id = normalizeLlmProviderId(provider);
  if (id === 'openai') {
    return {
      ok: true,
      provider: id,
      online: null,
      models: [],
      message: 'OpenAI uses Settings → OpenAI key (cloud)',
    };
  }
  const url = normalizeLlmBaseUrl(baseUrl, id);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    if (id === 'ollama') {
      const tagsRes = await fetchImpl(ollamaTagsUrl(url), {
        method: 'GET',
        signal: controller.signal,
      });
      if (tagsRes.ok) {
        const payload = await tagsRes.json();
        return {
          ok: true,
          provider: id,
          online: true,
          baseUrl: url,
          models: normalizeOllamaTags(payload),
        };
      }
    }
    const res = await fetchImpl(modelsUrl(url), {
      method: 'GET',
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) {
      return {
        ok: true,
        provider: id,
        online: false,
        baseUrl: url,
        models: [],
        status: res.status,
        message: `HTTP ${res.status}`,
      };
    }
    const payload = await res.json();
    return {
      ok: true,
      provider: id,
      online: true,
      baseUrl: url,
      models: normalizeModelList(payload),
    };
  } catch (err) {
    return {
      ok: true,
      provider: id,
      online: false,
      baseUrl: url,
      models: [],
      message: String(err?.message || err || 'offline'),
    };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Whether the local model reads images, from Ollama's model card (/api/show, no generation).
 * @returns {Promise<boolean|null>} null when the server does not say
 */
export async function ollamaModelSeesImages({ baseUrl, model, fetchImpl = globalThis.fetch } = {}) {
  try {
    const u = new URL(normalizeLlmBaseUrl(baseUrl, 'ollama'));
    u.pathname = '/api/show';
    u.search = '';
    const res = await fetchImpl(u.toString(), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model }),
    });
    if (!res.ok) return null;
    const { capabilities } = await res.json();
    return Array.isArray(capabilities) ? capabilities.includes('vision') : null;
  } catch {
    return null;
  }
}

/**
 * Pull an Ollama model (streams NDJSON). Requires confirmPull.
 * @param {object} args
 */
export async function pullOllamaModel({
  baseUrl,
  model,
  confirmPull = false,
  fetchImpl = globalThis.fetch,
  onProgress,
} = {}) {
  if (!confirmPull) {
    const err = new Error('confirmPull required');
    err.code = 'APPROVAL_REQUIRED';
    throw err;
  }
  const name = String(model || '').trim();
  if (!name) {
    const err = new Error('Model name required');
    err.code = 'NO_MODEL';
    throw err;
  }
  let pullUrl;
  try {
    const u = new URL(normalizeLlmBaseUrl(baseUrl, 'ollama'));
    u.pathname = '/api/pull';
    u.search = '';
    pullUrl = u.toString();
  } catch {
    pullUrl = 'http://127.0.0.1:11434/api/pull';
  }
  const res = await fetchImpl(pullUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name, stream: true }),
  });
  if (!res.ok) {
    const err = new Error(`Ollama pull HTTP ${res.status}`);
    err.code = 'PROVIDER';
    err.status = res.status;
    throw err;
  }
  const text = await res.text();
  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);
  let last = null;
  for (const line of lines) {
    try {
      last = JSON.parse(line);
      if (typeof onProgress === 'function') onProgress(last);
    } catch {
      /* ignore partial */
    }
  }
  if (last?.error) {
    const err = new Error(String(last.error));
    err.code = 'PROVIDER';
    throw err;
  }
  return { ok: true, model: name, lastStatus: last?.status || 'done' };
}
