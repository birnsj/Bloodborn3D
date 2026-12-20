/**
 * Browser client for localhost multi-provider LLM API.
 */

async function llmFetch(action, { method = 'GET', body } = {}) {
  const res = await fetch(`/api/llm?action=${encodeURIComponent(action)}`, {
    method,
    headers: body != null ? { 'Content-Type': 'application/json' } : undefined,
    body: body != null ? JSON.stringify(body) : undefined,
  });
  const raw = await res.text();
  let payload = null;
  try {
    payload = raw ? JSON.parse(raw) : null;
  } catch {
    payload = null;
  }
  if (!payload || typeof payload !== 'object') {
    const err = new Error(
      res.ok
        ? 'LLM API unavailable — restart the local editor server (npm run dev).'
        : `LLM API HTTP ${res.status}`,
    );
    err.code = 'BAD_RESPONSE';
    err.status = res.status;
    throw err;
  }
  if (!res.ok || payload.ok !== true) {
    const err = new Error(payload.error || `LLM API HTTP ${res.status}`);
    err.code = payload.code || 'HTTP';
    err.status = res.status;
    throw err;
  }
  return payload;
}

export function fetchLlmStatus() {
  return llmFetch('status');
}

export function fetchLlmPrefs() {
  return llmFetch('prefs');
}

export function saveLlmPrefs(patch) {
  return llmFetch('prefs', { method: 'POST', body: patch || {} });
}

export function testLlmConnection({ provider, baseUrl } = {}) {
  return llmFetch('test-connection', { method: 'POST', body: { provider, baseUrl } });
}

/** Start a downloaded Ollama install if needed, then probe the local server. */
export function connectOllama({ baseUrl } = {}) {
  return llmFetch('connect-ollama', { method: 'POST', body: { baseUrl } });
}

export function listLlmModels({ provider, baseUrl } = {}) {
  return llmFetch('list-models', { method: 'POST', body: { provider, baseUrl } });
}

export function fetchRecommendedModels() {
  return llmFetch('recommend-models');
}

/** Ollama pull — requires confirmPull:true on the server. */
export function pullLlmModel({ model, baseUrl, confirmPull = true } = {}) {
  return llmFetch('pull-model', {
    method: 'POST',
    body: { model, baseUrl, confirmPull: confirmPull === true },
  });
}

export function estimateLlmChat({
  provider,
  model,
  messages,
  imageCount = 0,
  projectContext = '',
  systemPrompt,
} = {}) {
  return llmFetch('estimate', {
    method: 'POST',
    body: {
      provider,
      model,
      messages,
      imageCount,
      projectContext,
      systemPrompt,
    },
  });
}

export function chatLlm({ estimateId, confirmSpend = false, images = [], baseUrl } = {}) {
  return llmFetch('chat', {
    method: 'POST',
    body: { estimateId, confirmSpend, images, baseUrl },
  });
}

/**
 * Estimate then confirmSpend in one helper (authoring panels).
 * @param {object} args
 * @param {AbortSignal} [args.signal] unused on HTTP layer today; reserved
 */
export async function estimateAndChat(args = {}) {
  const estimate = await estimateLlmChat(args);
  const chat = await chatLlm({
    estimateId: estimate.estimateId,
    confirmSpend: true,
    images: args.images || [],
    baseUrl: args.baseUrl,
  });
  return { estimate, chat };
}
