/**
 * Browser client for localhost OpenAI Ask API.
 * Never receives the raw API key after save.
 */

async function openaiFetch(action, { method = 'GET', body } = {}) {
  const res = await fetch(`/api/openai?action=${encodeURIComponent(action)}`, {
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
  // Vite SPA fallback can return index.html with 200 when the plugin is missing
  // (e.g. dev server not restarted). Never treat that as a successful save.
  if (!payload || typeof payload !== 'object') {
    const err = new Error(
      res.ok
        ? 'OpenAI API unavailable — restart the local editor server (npm run dev).'
        : `OpenAI API HTTP ${res.status}`,
    );
    err.code = 'BAD_RESPONSE';
    err.status = res.status;
    throw err;
  }
  if (!res.ok || payload.ok !== true) {
    const err = new Error(payload.error || `OpenAI API HTTP ${res.status}`);
    err.code = payload.code || 'HTTP';
    err.status = res.status;
    throw err;
  }
  return payload;
}

export function fetchOpenAiStatus() {
  return openaiFetch('status');
}

export function saveOpenAiKey(apiKey) {
  return openaiFetch('set-key', { method: 'POST', body: { apiKey } });
}

export function clearOpenAiKey() {
  return openaiFetch('clear-key', { method: 'POST', body: {} });
}

export function estimateOpenAiAsk({ messages, imageCount = 0, projectContext = '' } = {}) {
  return openaiFetch('estimate', {
    method: 'POST',
    body: { messages, imageCount, projectContext },
  });
}

/** Prices one sky panorama generation. Nothing is billed. */
export function estimateOpenAiSky({ prompt, sizeId, quality } = {}) {
  return openaiFetch('sky-estimate', { method: 'POST', body: { prompt, sizeId, quality } });
}

/** Spends one estimate on one generation. Only call after the author approves that estimate. */
export function generateOpenAiSky({ estimateId, confirmSpend = false } = {}) {
  return openaiFetch('sky-generate', { method: 'POST', body: { estimateId, confirmSpend } });
}

export function chatOpenAiAsk({ estimateId, confirmSpend = false, images = [] } = {}) {
  return openaiFetch('chat', {
    method: 'POST',
    body: { estimateId, confirmSpend, images },
  });
}
