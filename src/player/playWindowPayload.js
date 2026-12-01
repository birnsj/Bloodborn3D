/**
 * Hand-off payload for Play-in-window (sessionStorage, same-origin).
 * Must stay free of editor imports (architectureBoundaries).
 */

export const PLAY_WINDOW_STORAGE_PREFIX = 'bb.playWindow.payload.';

/** Read and consume a Play window payload. */
export function takePlayWindowPayload(id) {
  const key = `${PLAY_WINDOW_STORAGE_PREFIX}${String(id || '')}`;
  let raw = null;
  try {
    raw = sessionStorage.getItem(key);
  } catch {
    return null;
  }
  if (!raw) return null;
  try {
    sessionStorage.removeItem(key);
  } catch { /* ignore */ }
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}
