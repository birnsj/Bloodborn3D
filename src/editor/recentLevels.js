/**
 * File → Open Recent: MRU level file names (localStorage).
 * The menu filters to levels that still exist in the active project.
 */

export const RECENT_LEVELS_MAX = 10;
export const RECENT_LEVELS_STORAGE_KEY = 'bloodbound.editor.recentLevels.v1';
export const RECENT_LEVELS_EVENT = 'bb:recent-levels';

/** Stable empty list for useSyncExternalStore getSnapshot. */
export const EMPTY_RECENT_LEVELS = Object.freeze([]);

let cachedSnapshot = EMPTY_RECENT_LEVELS;

function storage() {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

function listsEqual(a, b) {
  if (a === b) return true;
  if (!a || !b || a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

/** Keep one array identity until the MRU contents actually change. */
function cacheSnapshot(list) {
  if (listsEqual(cachedSnapshot, list)) return cachedSnapshot;
  cachedSnapshot = list.length ? Object.freeze([...list]) : EMPTY_RECENT_LEVELS;
  return cachedSnapshot;
}

/**
 * @returns {string[]}
 */
export function loadRecentLevels() {
  try {
    const raw = storage()?.getItem(RECENT_LEVELS_STORAGE_KEY);
    if (!raw) return EMPTY_RECENT_LEVELS;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return EMPTY_RECENT_LEVELS;
    return normalizeRecentLevels(parsed);
  } catch {
    return EMPTY_RECENT_LEVELS;
  }
}

export function normalizeRecentLevels(list = []) {
  const out = [];
  const seen = new Set();
  for (const entry of list) {
    const name = typeof entry === 'string'
      ? entry.trim()
      : String(entry?.name || '').trim();
    if (!name) continue;
    const id = name.toLowerCase();
    if (seen.has(id)) continue;
    seen.add(id);
    out.push(name);
    if (out.length >= RECENT_LEVELS_MAX) break;
  }
  return out;
}

export function saveRecentLevels(list) {
  const next = normalizeRecentLevels(list);
  try {
    storage()?.setItem(RECENT_LEVELS_STORAGE_KEY, JSON.stringify(next));
  } catch {
    /* ignore quota */
  }
  return cacheSnapshot(next);
}

/** Push a level to the front of the recent list. */
export function rememberRecentLevel(levelName) {
  const name = String(levelName || '').trim();
  if (!name) return loadRecentLevels();
  const next = normalizeRecentLevels([name, ...loadRecentLevels()]);
  saveRecentLevels(next);
  try {
    window.dispatchEvent(new CustomEvent(RECENT_LEVELS_EVENT, { detail: next }));
  } catch {
    /* non-browser */
  }
  return next;
}

/** Recent names that still exist among `available` (case-insensitive). */
export function filterRecentLevels(available = [], list = loadRecentLevels()) {
  const present = new Map();
  for (const name of available) {
    const key = String(name || '').trim().toLowerCase();
    if (key && !present.has(key)) present.set(key, String(name).trim());
  }
  const out = [];
  for (const name of normalizeRecentLevels(list)) {
    const match = present.get(name.toLowerCase());
    if (!match) continue;
    out.push(match);
    if (out.length >= RECENT_LEVELS_MAX) break;
  }
  return out;
}

/**
 * Level to restore on editor start / project switch: newest recent that still
 * exists, else `fallback` if present, else the first available level.
 * @param {string[]} available
 * @param {{ fallback?: string|null, recent?: string[] }} [opts]
 * @returns {string|null}
 */
export function resolveLastLoadedLevel(available = [], {
  fallback = null,
  recent = loadRecentLevels(),
} = {}) {
  const list = Array.isArray(available) ? available.map(String) : [];
  const fromRecent = filterRecentLevels(list, recent);
  if (fromRecent[0]) return fromRecent[0];
  const fb = String(fallback || '').trim();
  if (fb) {
    const hit = list.find((n) => n.toLowerCase() === fb.toLowerCase());
    if (hit) return hit;
  }
  return list[0] || null;
}

export function subscribeRecentLevels(listener) {
  if (typeof window === 'undefined') return () => {};
  const onEvent = () => listener();
  const onStorage = (e) => {
    if (e.key === RECENT_LEVELS_STORAGE_KEY) listener();
  };
  window.addEventListener(RECENT_LEVELS_EVENT, onEvent);
  window.addEventListener('storage', onStorage);
  return () => {
    window.removeEventListener(RECENT_LEVELS_EVENT, onEvent);
    window.removeEventListener('storage', onStorage);
  };
}

/** Stable snapshot for useSyncExternalStore — same array until MRU changes. */
export function getRecentLevelsSnapshot() {
  return cacheSnapshot(loadRecentLevels());
}
