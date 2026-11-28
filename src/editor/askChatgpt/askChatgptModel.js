/** Ask ChatGPT panel prefs + shared prompt draft (editor-local only; no credentials). */

export const ASK_CHATGPT_URL = 'https://chatgpt.com';

export const ASK_FLOAT_W_DEFAULT = 360;
export const ASK_FLOAT_H_DEFAULT = 420;
export const ASK_FLOAT_W_MIN = 280;
export const ASK_FLOAT_W_MAX = 640;
export const ASK_FLOAT_H_MIN = 280;
export const ASK_FLOAT_H_MAX = 720;
export const ASK_HISTORY_MAX = 8;

export function clampAskFloatWidth(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return ASK_FLOAT_W_DEFAULT;
  return Math.min(ASK_FLOAT_W_MAX, Math.max(ASK_FLOAT_W_MIN, Math.round(n)));
}

export function clampAskFloatHeight(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return ASK_FLOAT_H_DEFAULT;
  return Math.min(ASK_FLOAT_H_MAX, Math.max(ASK_FLOAT_H_MIN, Math.round(n)));
}

function normalizeHistory(list) {
  if (!Array.isArray(list)) return [];
  const out = [];
  const seen = new Set();
  for (const entry of list) {
    const text = String(entry ?? '').trim();
    if (!text || seen.has(text)) continue;
    seen.add(text);
    out.push(text);
    if (out.length >= ASK_HISTORY_MAX) break;
  }
  return out;
}

export function normalizeAskChatgptState(raw = {}) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const xRaw = Number(src.floatX);
  const yRaw = Number(src.floatY);
  return {
    floatVisible: src.floatVisible === true,
    floatX: Number.isFinite(xRaw) ? Math.round(xRaw) : null,
    floatY: Number.isFinite(yRaw) ? Math.round(yRaw) : 72,
    floatW: clampAskFloatWidth(src.floatW),
    floatH: clampAskFloatHeight(src.floatH),
    prompt: typeof src.prompt === 'string' ? src.prompt : '',
    history: normalizeHistory(src.history),
  };
}

export function askFloatVisible(state) {
  return normalizeAskChatgptState(state).floatVisible === true;
}

export function askFloatSize(state) {
  const next = normalizeAskChatgptState(state);
  return { w: next.floatW, h: next.floatH };
}

export function askFloatPosition(state) {
  const next = normalizeAskChatgptState(state);
  return { x: next.floatX, y: next.floatY };
}

export function setAskFloatVisible(state, visible) {
  return normalizeAskChatgptState({
    ...state,
    floatVisible: Boolean(visible),
  });
}

export function setAskFloatSize(state, size = {}) {
  return normalizeAskChatgptState({
    ...state,
    floatW: size.w,
    floatH: size.h,
  });
}

export function setAskFloatPosition(state, pos = {}) {
  return normalizeAskChatgptState({
    ...state,
    floatX: pos.x,
    floatY: pos.y,
  });
}

export function setAskPrompt(state, prompt) {
  return normalizeAskChatgptState({
    ...state,
    prompt: typeof prompt === 'string' ? prompt : '',
  });
}

/** Push current prompt onto history (newest first) when non-empty. */
export function rememberAskPrompt(state, prompt) {
  const text = String(prompt ?? '').trim();
  const base = normalizeAskChatgptState(state);
  if (!text) return base;
  const history = normalizeHistory([text, ...base.history]);
  return normalizeAskChatgptState({ ...base, history });
}
