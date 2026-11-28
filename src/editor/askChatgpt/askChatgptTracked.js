/**
 * Saved Ask answers (local only — survive Clear thread).
 */

export const ASK_TRACKED_STORAGE_KEY = 'bloodbound.editor.askChatgpt.tracked.v1';
export const ASK_TRACKED_CHANGED_EVENT = 'bb:ask-chatgpt-tracked';
export const ASK_TRACKED_MAX = 50;
export const ASK_TRACKED_TEXT_MAX = 12_000;

function storage() {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

function clip(text, max = ASK_TRACKED_TEXT_MAX) {
  const s = typeof text === 'string' ? text : '';
  if (s.length <= max) return s;
  return `${s.slice(0, max)}…`;
}

function makeId() {
  return `ask-track-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

/** Stable fingerprint for dedupe (question + answer). */
export function askTrackFingerprint(question, answer) {
  return `${clip(question, 4000)}\n---\n${clip(answer, ASK_TRACKED_TEXT_MAX)}`;
}

export function createTrackedAskEntry(partial = {}) {
  const question = clip(partial.question || '');
  const answer = clip(partial.answer || '');
  return {
    id: typeof partial.id === 'string' && partial.id ? partial.id : makeId(),
    question,
    answer,
    levelName: typeof partial.levelName === 'string' ? partial.levelName : '',
    fingerprint: typeof partial.fingerprint === 'string' && partial.fingerprint
      ? partial.fingerprint
      : askTrackFingerprint(question, answer),
    trackedAt: Number.isFinite(Number(partial.trackedAt))
      ? Number(partial.trackedAt)
      : Date.now(),
  };
}

export function normalizeTrackedAskEntry(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const answer = typeof raw.answer === 'string' ? raw.answer.trim() : '';
  if (!answer) return null;
  return createTrackedAskEntry(raw);
}

export function normalizeTrackedAskDoc(raw) {
  const list = Array.isArray(raw?.items) ? raw.items : Array.isArray(raw) ? raw : [];
  const out = [];
  const seen = new Set();
  for (const entry of list) {
    const item = normalizeTrackedAskEntry(entry);
    if (!item || seen.has(item.id) || seen.has(item.fingerprint)) continue;
    seen.add(item.id);
    seen.add(item.fingerprint);
    out.push(item);
  }
  return { items: out.slice(0, ASK_TRACKED_MAX) };
}

export function loadAskTrackedFromStorage() {
  try {
    const raw = storage()?.getItem(ASK_TRACKED_STORAGE_KEY);
    if (!raw) return normalizeTrackedAskDoc({});
    return normalizeTrackedAskDoc(JSON.parse(raw));
  } catch {
    return normalizeTrackedAskDoc({});
  }
}

function emit(doc) {
  try {
    window.dispatchEvent(new CustomEvent(ASK_TRACKED_CHANGED_EVENT, { detail: doc }));
  } catch {
    /* non-browser */
  }
}

export function persistAskTracked(doc) {
  const next = normalizeTrackedAskDoc(doc);
  try {
    storage()?.setItem(ASK_TRACKED_STORAGE_KEY, JSON.stringify(next));
  } catch {
    /* quota */
  }
  emit(next);
  return next;
}

export function findTrackedByFingerprint(doc, fingerprint) {
  const items = normalizeTrackedAskDoc(doc).items;
  return items.find((item) => item.fingerprint === fingerprint) || null;
}

export function isAnswerTracked(doc, question, answer) {
  return Boolean(findTrackedByFingerprint(doc, askTrackFingerprint(question, answer)));
}

/**
 * Track an assistant answer (with preceding user question when available).
 * @returns {{ doc: object, entry: object | null, already: boolean }}
 */
export function trackAskAnswer({ question = '', answer = '', levelName = '' } = {}) {
  const text = typeof answer === 'string' ? answer.trim() : '';
  if (!text) {
    return { doc: loadAskTrackedFromStorage(), entry: null, already: false };
  }
  const prev = loadAskTrackedFromStorage();
  const fingerprint = askTrackFingerprint(question, text);
  const existing = findTrackedByFingerprint(prev, fingerprint);
  if (existing) {
    return { doc: prev, entry: existing, already: true };
  }
  const entry = createTrackedAskEntry({
    question,
    answer: text,
    levelName,
    fingerprint,
  });
  const doc = persistAskTracked({
    items: [entry, ...prev.items].slice(0, ASK_TRACKED_MAX),
  });
  return { doc, entry, already: false };
}

export function untrackAskAnswer(id) {
  const prev = loadAskTrackedFromStorage();
  const nextItems = prev.items.filter((item) => item.id !== id);
  if (nextItems.length === prev.items.length) return prev;
  return persistAskTracked({ items: nextItems });
}

export function clearAskTracked() {
  return persistAskTracked({ items: [] });
}
