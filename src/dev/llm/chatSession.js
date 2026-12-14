/**
 * Multi-provider chat: estimate → confirmSpend → chat completions.
 * Providers: openai | ollama | lmstudio (OpenAI-compatible /v1).
 */
import { randomUUID } from 'node:crypto';
import {
  OPENAI_ASK_MODEL,
  OPENAI_ASK_SYSTEM,
  estimateAskCostUsd,
  estimateAskTokens,
  fingerprintAskRequest,
  formatAskCostUsd,
  normalizeAskMessages,
} from '../../providers/openai/openaiModels.js';
import {
  LLM_PROVIDERS,
  isLocalLlmProvider,
  normalizeLlmBaseUrl,
  normalizeLlmProviderId,
} from '../../providers/llm/llmProviders.js';
import { readOpenAiKeyDoc } from '../openai/openaiSession.js';
import { readLlmPrefs } from './llmPrefs.js';

/** @type {Map<string, object>} */
const estimates = new Map();
const ESTIMATE_TTL_MS = 10 * 60 * 1000;

export function clearLlmChatSessionState() {
  estimates.clear();
}

/**
 * @param {object} args
 * @param {string} [args.provider]
 * @param {string} [args.model]
 * @param {unknown} args.messages
 * @param {number} [args.imageCount]
 * @param {string} [args.projectContext]
 * @param {string} [args.systemPrompt]
 */
export function createChatEstimate({
  provider = LLM_PROVIDERS.openai,
  model,
  messages,
  imageCount = 0,
  projectContext = '',
  systemPrompt,
} = {}) {
  const providerId = normalizeLlmProviderId(provider);
  const local = isLocalLlmProvider(providerId);
  const normalized = normalizeAskMessages(messages);
  if (normalized.length === 0) {
    const err = new Error('Add a message before estimating');
    err.code = 'EMPTY_MESSAGES';
    throw err;
  }
  const context = String(projectContext || '').slice(0, 12000);
  const resolvedModel = (typeof model === 'string' && model.trim())
    ? model.trim()
    : (providerId === LLM_PROVIDERS.openai ? OPENAI_ASK_MODEL : '');
  if (!resolvedModel && local) {
    const err = new Error('Select a local model before estimating');
    err.code = 'NO_MODEL';
    throw err;
  }
  const tokens = estimateAskTokens(normalized, local ? 0 : imageCount, context);
  const estimatedUsd = local ? 0 : estimateAskCostUsd(tokens);
  const fingerprint = fingerprintAskRequest({
    messages: normalized,
    imageCount: tokens.imageCount,
    model: resolvedModel || OPENAI_ASK_MODEL,
    projectContext: context,
  });
  const estimateId = randomUUID();
  const record = {
    estimateId,
    fingerprint,
    provider: providerId,
    model: resolvedModel || OPENAI_ASK_MODEL,
    messages: normalized,
    projectContext: context,
    systemPrompt: typeof systemPrompt === 'string' ? systemPrompt : null,
    imageCount: tokens.imageCount,
    tokens,
    estimatedUsd,
    local,
    createdAt: Date.now(),
    spent: false,
  };
  estimates.set(estimateId, record);
  return {
    ok: true,
    estimateId,
    provider: providerId,
    model: record.model,
    local,
    inputTokens: tokens.inputTokens,
    outputTokens: tokens.outputTokens,
    totalTokens: tokens.totalTokens,
    imageCount: tokens.imageCount,
    estimatedUsd,
    estimatedUsdLabel: local ? '$0 / Local' : formatAskCostUsd(estimatedUsd),
  };
}

function getLiveEstimate(estimateId) {
  const record = estimates.get(estimateId);
  if (!record) {
    const err = new Error('Estimate not found or expired — estimate again');
    err.code = 'ESTIMATE_NOT_FOUND';
    throw err;
  }
  if (Date.now() - record.createdAt > ESTIMATE_TTL_MS) {
    estimates.delete(estimateId);
    const err = new Error('Estimate expired — estimate again');
    err.code = 'ESTIMATE_EXPIRED';
    throw err;
  }
  if (record.spent) {
    const err = new Error('This estimate was already spent');
    err.code = 'ALREADY_SPENT';
    throw err;
  }
  return record;
}

/**
 * @param {object} args
 */
export async function approveAndChat({
  projectRoot,
  estimateId,
  confirmSpend = false,
  images = [],
  baseUrl: baseUrlOverride,
  fetchImpl = globalThis.fetch,
  signal,
} = {}) {
  if (!confirmSpend) {
    const err = new Error('confirmSpend required');
    err.code = 'APPROVAL_REQUIRED';
    throw err;
  }
  const record = getLiveEstimate(estimateId);
  const providerId = normalizeLlmProviderId(record.provider);
  const local = isLocalLlmProvider(providerId);

  let apiKey = '';
  let chatBase = normalizeLlmBaseUrl(null, LLM_PROVIDERS.openai);
  if (local) {
    const prefs = await readLlmPrefs(projectRoot);
    chatBase = normalizeLlmBaseUrl(
      baseUrlOverride || prefs.baseUrls?.[providerId],
      providerId,
    );
  } else {
    const doc = await readOpenAiKeyDoc(projectRoot);
    if (!doc.apiKey) {
      const err = new Error('OpenAI API key not set — Edit → Settings');
      err.code = 'NO_API_KEY';
      throw err;
    }
    apiKey = doc.apiKey;
    chatBase = 'https://api.openai.com/v1';
  }

  let lastUserIndex = -1;
  for (let i = 0; i < record.messages.length; i += 1) {
    if (record.messages[i].role === 'user') lastUserIndex = i;
  }

  const allowVision = !local && Array.isArray(images) && images.length > 0;
  const mapMessage = (msg, index) => {
    if (index === lastUserIndex && allowVision) {
      const parts = [{ type: 'text', text: msg.content || '(see attached image)' }];
      for (const img of images.slice(0, 4)) {
        if (!img?.dataUrl || typeof img.dataUrl !== 'string') continue;
        if (!img.dataUrl.startsWith('data:image/')) continue;
        parts.push({
          type: 'image_url',
          image_url: { url: img.dataUrl },
        });
      }
      return { role: 'user', content: parts };
    }
    return { role: msg.role, content: msg.content };
  };

  // AI Authoring packs already include a domain system message — do not also inject
  // the Ask ChatGPT system prompt (that conflict hung / confused small local models).
  const hasDomainSystem = record.messages.some((m) => m.role === 'system');
  /** @type {{ role: string, content: unknown }[]} */
  let apiMessages;
  if (typeof record.systemPrompt === 'string' && record.systemPrompt.trim()) {
    const systemContent = record.projectContext
      ? `${record.systemPrompt}\n\neditorContext=${record.projectContext}`
      : record.systemPrompt;
    apiMessages = [
      { role: 'system', content: systemContent },
      ...record.messages.filter((m) => m.role !== 'system').map(mapMessage),
    ];
  } else if (hasDomainSystem) {
    apiMessages = record.messages.map(mapMessage);
    if (record.projectContext) {
      const firstSystem = apiMessages.find((m) => m.role === 'system');
      if (firstSystem && typeof firstSystem.content === 'string') {
        firstSystem.content = `${firstSystem.content}\n\neditorContext=${record.projectContext}`;
      }
    }
  } else {
    const systemContent = record.projectContext
      ? `${OPENAI_ASK_SYSTEM}\n\neditorContext=${record.projectContext}`
      : OPENAI_ASK_SYSTEM;
    apiMessages = [
      { role: 'system', content: systemContent },
      ...record.messages.map(mapMessage),
    ];
  }

  record.spent = true;

  const headers = { 'Content-Type': 'application/json' };
  if (apiKey) headers.Authorization = `Bearer ${apiKey}`;
  // Some LM Studio setups accept any non-empty bearer.
  else if (providerId === 'lmstudio') headers.Authorization = 'Bearer lm-studio';

  let response;
  try {
    response = await fetchImpl(`${chatBase.replace(/\/+$/, '')}/chat/completions`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        model: record.model,
        messages: apiMessages,
        temperature: 0.4,
      }),
      signal,
    });
  } catch (err) {
    record.spent = false;
    if (err?.name === 'AbortError') {
      const wrapped = new Error('Cancelled');
      wrapped.code = 'ABORTED';
      throw wrapped;
    }
    const wrapped = new Error(String(err?.message || err || 'Network error'));
    wrapped.code = 'NETWORK';
    throw wrapped;
  }

  let payload;
  try {
    payload = await response.json();
  } catch {
    record.spent = false;
    const err = new Error('Invalid JSON from chat provider');
    err.code = 'BAD_RESPONSE';
    throw err;
  }

  if (!response.ok) {
    if (local) record.spent = false;
    const msg = payload?.error?.message || payload?.error || `Chat HTTP ${response.status}`;
    const err = new Error(typeof msg === 'string' ? msg : `Chat HTTP ${response.status}`);
    err.code = response.status === 401 ? 'AUTH' : 'PROVIDER';
    err.status = response.status;
    throw err;
  }

  const text = payload?.choices?.[0]?.message?.content;
  if (typeof text !== 'string' || !text.trim()) {
    if (local) record.spent = false;
    const err = new Error('Empty reply from model');
    err.code = 'EMPTY_REPLY';
    throw err;
  }

  estimates.delete(estimateId);
  return {
    ok: true,
    provider: providerId,
    model: record.model,
    local,
    reply: text.trim(),
    usage: payload.usage || null,
    estimateId,
    estimatedUsd: record.estimatedUsd,
  };
}
