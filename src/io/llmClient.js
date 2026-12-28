/**
 * Browser client for localhost multi-provider LLM API.
 */

async function llmFetch(action, { method = 'GET', body, signal } = {}) {
  const res = await fetch(`/api/llm?action=${encodeURIComponent(action)}`, {
    method,
    headers: body != null ? { 'Content-Type': 'application/json' } : undefined,
    body: body != null ? JSON.stringify(body) : undefined,
    signal,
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

/** Whether the selected chat model can read images. Does not generate or spend. */
export function fetchLlmVisionCapability({ provider, model, baseUrl } = {}) {
  return llmFetch('vision-capability', {
    method: 'POST',
    body: { provider, model, baseUrl },
  });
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
  signal,
} = {}) {
  return llmFetch('estimate', {
    method: 'POST',
    signal,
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

export function chatLlm({ estimateId, confirmSpend = false, images = [], baseUrl, signal } = {}) {
  return llmFetch('chat', {
    method: 'POST',
    signal,
    body: { estimateId, confirmSpend, images, baseUrl },
  });
}

/**
 * Estimate then confirmSpend in one helper (authoring panels).
 * @param {object} args
 * @param {AbortSignal} [args.signal]
 */
export async function estimateAndChat(args = {}) {
  const estimate = await estimateLlmChat(args);
  const chat = await chatLlm({
    estimateId: estimate.estimateId,
    confirmSpend: true,
    images: args.images || [],
    baseUrl: args.baseUrl,
    signal: args.signal,
  });
  return { estimate, chat };
}
