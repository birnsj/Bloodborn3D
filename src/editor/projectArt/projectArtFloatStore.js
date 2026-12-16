/**
 * Floating Project Art image preview — shell-global, survives workspace switches.
 * Geometry persisted in localStorage; item is session-only.
 */

const LISTENERS = new Set();

/** Optional hook after open (e.g. face texture → return to Level). */
let openedHandler = null;

export const PROJECT_ART_FLOAT_STORAGE_KEY = 'bloodbound.editor.projectArt.float.v1';

export const FLOAT_W_DEFAULT = 640;
export const FLOAT_H_DEFAULT = 720;
export const FLOAT_W_MIN = 360;
export const FLOAT_H_MIN = 320;
export const FLOAT_W_MAX = 1600;
export const FLOAT_H_MAX = 1200;

function storage() {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

export function clampFloatWidth(n) {
  const v = Number(n);
  if (!Number.isFinite(v)) return FLOAT_W_DEFAULT;
  return Math.min(FLOAT_W_MAX, Math.max(FLOAT_W_MIN, Math.round(v)));
}

export function clampFloatHeight(n) {
  const v = Number(n);
  if (!Number.isFinite(v)) return FLOAT_H_DEFAULT;
  return Math.min(FLOAT_H_MAX, Math.max(FLOAT_H_MIN, Math.round(v)));
}

/** Snapshot of a library item enough to resolve a preview URL later. */
export function snapshotFloatItem(item) {
  if (!item || typeof item !== 'object') return null;
  const id = String(item.id || '').trim();
  if (!id) return null;
  const imageUrl = typeof item.imageUrl === 'string' && item.imageUrl.trim()
    ? item.imageUrl.trim()
    : null;
  // Staged OpenArt / Meshy / Tripo refs may only have a preview URL (no library path).
  if (!item.relativePath && item.source !== 'gdrive' && !imageUrl && !item.driveFileId) {
    return null;
  }
  return {
    id,
    title: String(item.title || item.relativePath || id),
    relativePath: item.relativePath != null ? String(item.relativePath) : null,
    source: item.source === 'gdrive' ? 'gdrive' : 'local',
    driveFileId: item.driveFileId ? String(item.driveFileId) : null,
    driveLibraryId: item.driveLibraryId ? String(item.driveLibraryId) : null,
    imageUrl,
  };
}

function loadGeometry() {
  try {
    const raw = storage()?.getItem(PROJECT_ART_FLOAT_STORAGE_KEY);
    if (!raw) return { w: FLOAT_W_DEFAULT, h: FLOAT_H_DEFAULT, x: null, y: 72 };
    const parsed = JSON.parse(raw);
    return {
      w: clampFloatWidth(parsed?.w),
      h: clampFloatHeight(parsed?.h),
      x: Number.isFinite(Number(parsed?.x)) ? Math.round(Number(parsed.x)) : null,
      y: Number.isFinite(Number(parsed?.y)) ? Math.max(0, Math.round(Number(parsed.y))) : 72,
    };
  } catch {
    return { w: FLOAT_W_DEFAULT, h: FLOAT_H_DEFAULT, x: null, y: 72 };
  }
}

function saveGeometry(geo) {
  try {
    storage()?.setItem(PROJECT_ART_FLOAT_STORAGE_KEY, JSON.stringify({
      w: geo.w,
      h: geo.h,
      x: geo.x,
      y: geo.y,
    }));
  } catch {
    /* quota */
  }
}

function initialState() {
  const geo = loadGeometry();
  return {
    visible: false,
    item: null,
    /** When true, open with Select Region armed (Meshy / OpenArt double-click). */
    armRegion: false,
    w: geo.w,
    h: geo.h,
    x: geo.x,
    y: geo.y,
  };
}

let state = initialState();

function emit() {
  for (const listener of LISTENERS) {
    try { listener(state); } catch { /* ignore */ }
  }
}

export function getProjectArtFloatState() {
  return state;
}

export function subscribeProjectArtFloat(listener) {
  LISTENERS.add(listener);
  return () => LISTENERS.delete(listener);
}

/** Register a callback invoked after a successful open (one active handler). */
export function setProjectArtFloatOpenedHandler(fn) {
  openedHandler = typeof fn === 'function' ? fn : null;
}

/**
 * Open (or replace) the floating preview with this library item or staged URL ref.
 * @param {object} item
 * @param {{ armRegion?: boolean }} [options]
 */
export function openProjectArtFloat(item, options = {}) {
  const snap = snapshotFloatItem(item);
  if (!snap) return state;
  state = {
    ...state,
    visible: true,
    item: snap,
    armRegion: Boolean(options?.armRegion),
  };
  emit();
  try { openedHandler?.(state); } catch { /* ignore */ }
  return state;
}

export function closeProjectArtFloat() {
  if (!state.visible) return state;
  state = { ...state, visible: false };
  emit();
  return state;
}

export function updateProjectArtFloatGeometry({ x, y, w, h } = {}) {
  const next = {
    ...state,
    x: x != null ? Math.round(Number(x)) : state.x,
    y: y != null ? Math.max(0, Math.round(Number(y))) : state.y,
    w: w != null ? clampFloatWidth(w) : state.w,
    h: h != null ? clampFloatHeight(h) : state.h,
  };
  if (
    next.x === state.x
    && next.y === state.y
    && next.w === state.w
    && next.h === state.h
  ) {
    return state;
  }
  state = next;
  saveGeometry(state);
  emit();
  return state;
}

export function __testResetProjectArtFloat() {
  state = initialState();
  for (const listener of LISTENERS) {
    try { listener(state); } catch { /* ignore */ }
  }
}
