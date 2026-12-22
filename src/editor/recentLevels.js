/**
 * File → Open Recent: MRU game-map file names (localStorage).
 * The menu filters to Project Content maps that still exist in the active project.
 * Engine Content acceptance / tutorial / verify levels stay openable from the
 * Content Browser; they are not this game's maps.
 */

import {
  PROJECT_LEVELS_FOLDER,
  preferredLevelsFolderForName,
} from '../assets/levelRoots.js';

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

/** True for this game's maps (Project Content), including acceptance-gothic-mansion. */
export function isGameMapLevelName(name) {
  const raw = String(name || '').trim();
  if (!raw) return false;
  return preferredLevelsFolderForName(raw) === PROJECT_LEVELS_FOLDER;
}

/** Push a game map to the front of the recent list. Engine levels are ignored. */
export function rememberRecentLevel(levelName) {
  const name = String(levelName || '').trim();
  if (!name) return loadRecentLevels();
  if (!isGameMapLevelName(name)) return loadRecentLevels();
  const next = normalizeRecentLevels([name, ...loadRecentLevels()]);
  saveRecentLevels(next);
  try {
    window.dispatchEvent(new CustomEvent(RECENT_LEVELS_EVENT, { detail: next }));
  } catch {
    /* non-browser */
  }
  return next;
}

/** Recent game maps that still exist among `available` (case-insensitive). */
export function filterRecentLevels(available = [], list = loadRecentLevels()) {
  const present = new Map();
  for (const name of available) {
    const trimmed = String(name || '').trim();
    if (!isGameMapLevelName(trimmed)) continue;
    const key = trimmed.toLowerCase();
    if (key && !present.has(key)) present.set(key, trimmed);
  }
  const out = [];
  for (const name of normalizeRecentLevels(list)) {
    if (!isGameMapLevelName(name)) continue;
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
  const gameMaps = list.filter((name) => isGameMapLevelName(name));
  const fromRecent = filterRecentLevels(gameMaps, recent);
  if (fromRecent[0]) return fromRecent[0];
  const fb = String(fallback || '').trim();
  if (fb && isGameMapLevelName(fb)) {
    const hit = gameMaps.find((n) => n.toLowerCase() === fb.toLowerCase());
    if (hit) return hit;
  }
  return gameMaps[0] || null;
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
