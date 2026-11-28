/**
 * Shared Ask ChatGPT state (float prefs + prompt draft).
 * localStorage only — no credentials, not level JSON.
 */
import {
  normalizeAskChatgptState,
  rememberAskPrompt,
  setAskFloatPosition,
  setAskFloatSize,
  setAskFloatVisible,
  setAskPrompt,
} from './askChatgptModel.js';

export const ASK_CHATGPT_STORAGE_KEY = 'bloodbound.editor.askChatgpt.v1';
export const ASK_CHATGPT_CHANGED_EVENT = 'bb:ask-chatgpt-changed';

function storage() {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

export function loadAskChatgptStateFromStorage() {
  try {
    const raw = storage()?.getItem(ASK_CHATGPT_STORAGE_KEY);
    if (!raw) return normalizeAskChatgptState({});
    return normalizeAskChatgptState(JSON.parse(raw));
  } catch {
    return normalizeAskChatgptState({});
  }
}

export function saveAskChatgptStateToStorage(state) {
  const next = normalizeAskChatgptState(state);
  try {
    storage()?.setItem(ASK_CHATGPT_STORAGE_KEY, JSON.stringify(next));
  } catch {
    /* ignore quota */
  }
  return next;
}

export function getAskFloatVisibleSync() {
  return loadAskChatgptStateFromStorage().floatVisible === true;
}

function emitChanged(state) {
  try {
    window.dispatchEvent(new CustomEvent(ASK_CHATGPT_CHANGED_EVENT, { detail: state }));
  } catch {
    /* non-browser */
  }
}

export function persistAskChatgptState(state) {
  const next = saveAskChatgptStateToStorage(state);
  emitChanged(next);
  return next;
}

export function toggleAskFloatVisible() {
  const prev = loadAskChatgptStateFromStorage();
  return persistAskChatgptState(setAskFloatVisible(prev, !prev.floatVisible));
}

export function openAskFloat() {
  const prev = loadAskChatgptStateFromStorage();
  return persistAskChatgptState(setAskFloatVisible(prev, true));
}

export function closeAskFloat() {
  const prev = loadAskChatgptStateFromStorage();
  return persistAskChatgptState(setAskFloatVisible(prev, false));
}

export function updateAskPrompt(prompt) {
  const prev = loadAskChatgptStateFromStorage();
  return persistAskChatgptState(setAskPrompt(prev, prompt));
}

export function updateAskFloatGeometry({ x, y, w, h } = {}) {
  let next = loadAskChatgptStateFromStorage();
  if (x != null || y != null) {
    next = setAskFloatPosition(next, {
      x: x != null ? x : next.floatX,
      y: y != null ? y : next.floatY,
    });
  }
  if (w != null || h != null) {
    next = setAskFloatSize(next, {
      w: w != null ? w : next.floatW,
      h: h != null ? h : next.floatH,
    });
  }
  return persistAskChatgptState(next);
}

export function rememberAndPersistPrompt(prompt) {
  const prev = loadAskChatgptStateFromStorage();
  return persistAskChatgptState(rememberAskPrompt(prev, prompt));
}
