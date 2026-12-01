/**
 * Hand-off payload for Play-in-window (same-origin).
 * Must stay free of editor imports (architectureBoundaries).
 *
 * The editor writes the payload to sessionStorage (copied into the popup when it opens as a
 * normal auxiliary window) AND to localStorage. sessionStorage is not shared when the
 * browser opens the popup without an opener relationship (noopener / COOP policies), so
 * localStorage is the fallback that makes the hand-off independent of that.
 */

export const PLAY_WINDOW_STORAGE_PREFIX = 'bb.playWindow.payload.';

/** Payloads older than this are leftovers from a crashed/closed session. */
export const PLAY_WINDOW_PAYLOAD_MAX_AGE_MS = 60 * 60 * 1000;

function keyFor(id) {
  return `${PLAY_WINDOW_STORAGE_PREFIX}${String(id || '')}`;
}

function stores() {
  const list = [];
  try { if (typeof sessionStorage !== 'undefined') list.push(sessionStorage); } catch { /* denied */ }
  try { if (typeof localStorage !== 'undefined') list.push(localStorage); } catch { /* denied */ }
  return list;
}

/**
 * Write the payload to every available store.
 * @throws when no store accepted it (quota exceeded / storage disabled)
 */
export function storePlayWindowPayload(id, payload) {
  const raw = JSON.stringify(payload);
  const key = keyFor(id);
  let stored = false;
  let lastError = null;
  for (const store of stores()) {
    try {
      store.setItem(key, raw);
      stored = true;
    } catch (err) {
      lastError = err;
    }
  }
  if (!stored) {
    throw new Error(lastError?.message || 'No storage available for the Play window hand-off');
  }
}

/** Remove a payload from every store (idempotent). */
export function removePlayWindowPayload(id) {
  const key = keyFor(id);
  for (const store of stores()) {
    try { store.removeItem(key); } catch { /* ignore */ }
  }
}

/** Delete payloads left behind by sessions that never consumed them. */
export function prunePlayWindowPayloads(now = Date.now()) {
  for (const store of stores()) {
    try {
      const stale = [];
      for (let i = 0; i < store.length; i += 1) {
        const key = store.key(i);
        if (!key || !key.startsWith(PLAY_WINDOW_STORAGE_PREFIX)) continue;
        let createdAt = 0;
        try { createdAt = Number(JSON.parse(store.getItem(key))?.createdAt) || 0; } catch { /* unreadable */ }
        if (!createdAt || now - createdAt > PLAY_WINDOW_PAYLOAD_MAX_AGE_MS) stale.push(key);
      }
      for (const key of stale) store.removeItem(key);
    } catch { /* ignore */ }
  }
}

/** Read and consume a Play window payload (session copy first, then the localStorage copy). */
export function takePlayWindowPayload(id) {
  const key = keyFor(id);
  let raw = null;
  for (const store of stores()) {
    try {
      raw = store.getItem(key);
    } catch {
      raw = null;
    }
    if (raw) break;
  }
  removePlayWindowPayload(id);
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}
