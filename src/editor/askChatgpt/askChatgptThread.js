/**
 * Multi-turn Ask thread (text persisted; image blobs session-only via attachments store).
 */
import { normalizeAskMessages } from '../../providers/openai/openaiModels.js';

export const ASK_THREAD_STORAGE_KEY = 'bloodbound.editor.askChatgpt.thread.v1';
export const ASK_THREAD_CHANGED_EVENT = 'bb:ask-chatgpt-thread';
export const ASK_THREAD_MAX_MESSAGES = 40;

function storage() {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

export function normalizeAskThread(raw) {
  const messages = normalizeAskMessages(raw?.messages ?? raw);
  return { messages: messages.slice(-ASK_THREAD_MAX_MESSAGES) };
}

export function loadAskThreadFromStorage() {
  try {
    const raw = storage()?.getItem(ASK_THREAD_STORAGE_KEY);
    if (!raw) return normalizeAskThread({});
    return normalizeAskThread(JSON.parse(raw));
  } catch {
    return normalizeAskThread({});
  }
}

function emit(thread) {
  try {
    window.dispatchEvent(new CustomEvent(ASK_THREAD_CHANGED_EVENT, { detail: thread }));
  } catch {
    /* non-browser */
  }
}

export function persistAskThread(thread) {
  const next = normalizeAskThread(thread);
  try {
    storage()?.setItem(ASK_THREAD_STORAGE_KEY, JSON.stringify(next));
  } catch {
    /* quota */
  }
  emit(next);
  return next;
}

export function clearAskThread() {
  return persistAskThread({ messages: [] });
}

export function appendAskMessage(role, content) {
  const prev = loadAskThreadFromStorage();
  const text = typeof content === 'string' ? content : '';
  if (role !== 'user' && role !== 'assistant') return prev;
  if (!text.trim() && role === 'user') return prev;
  return persistAskThread({
    messages: [...prev.messages, { role, content: text }],
  });
}

/** Convert Blob to data URL for vision API (client-side only). */
export function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(reader.error || new Error('read failed'));
    reader.readAsDataURL(blob);
  });
}
