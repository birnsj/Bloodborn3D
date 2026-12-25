/**
 * Floating Project Art image previews — shell-global, survives workspace switches.
 * Geometry of the last focused window is persisted; open windows are session-only.
 */

const LISTENERS = new Set();

/** Optional hook after open (e.g. face texture → return to Level). */
let openedHandler = null;

export const PROJECT_ART_FLOAT_STORAGE_KEY = 'bloodbound.editor.projectArt.float.v1';

export const FLOAT_W_DEFAULT = 640;
export const FLOAT_H_DEFAULT = 720;
export const FLOAT_W_MIN = 240;
export const FLOAT_H_MIN = 160;
export const FLOAT_W_MAX = 1600;
export const FLOAT_H_MAX = 1200;
export const FLOAT_CASCADE = 28;
/** Open previews at half the image's native pixel size. */
export const FLOAT_OPEN_SCALE = 0.5;
/** Keep this much of the title bar on screen so the window can still be grabbed. */
export const FLOAT_TITLE_GRAB = 36;
/** Keep this much of the window on screen at the left and right edges. */
export const FLOAT_EDGE_GRAB = 48;
/** Drop placement: put the title bar under the cursor. */
export const FLOAT_DROP_OFFSET_X = 24;
export const FLOAT_DROP_OFFSET_Y = 16;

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

/**
 * Size the floating preview to half the image plus header / action chrome.
 * If half size still exceeds the viewport, scale further so the window stays on screen.
 */
export function fitProjectArtFloatSize({
  naturalW,
  naturalH,
  chromeW = 0,
  chromeH = 0,
  viewportW = 1280,
  viewportH = 800,
} = {}) {
  const nw = Math.max(1, Number(naturalW) || 1);
  const nh = Math.max(1, Number(naturalH) || 1);
  const padW = Math.max(0, Number(chromeW) || 0);
  const padH = Math.max(0, Number(chromeH) || 0);
  const capW = Math.min(FLOAT_W_MAX, Math.max(FLOAT_W_MIN, Math.round((Number(viewportW) || 1280) - 16)));
  const capH = Math.min(FLOAT_H_MAX, Math.max(FLOAT_H_MIN, Math.round((Number(viewportH) || 800) - 16)));
  const availW = Math.max(1, capW - padW);
  const availH = Math.max(1, capH - padH);
  const scale = Math.min(FLOAT_OPEN_SCALE, availW / nw, availH / nh);
  const imgW = Math.max(1, Math.round(nw * scale));
  const imgH = Math.max(1, Math.round(nh * scale));
  return {
    w: clampFloatWidth(imgW + padW),
    h: clampFloatHeight(imgH + padH),
  };
}

/**
 * Keep the title bar and a side grab strip on screen.
 * The rest of the window may hang off the bottom or sides so a drag can sit
 * where the user left it.
 */
export function clampProjectArtFloatPosition({
  x,
  y,
  w,
  viewportW = 1280,
  viewportH = 800,
} = {}) {
  const width = Math.max(1, Number(w) || 1);
  const vw = Math.max(1, Number(viewportW) || 1280);
  const vh = Math.max(1, Number(viewportH) || 800);
  const minX = FLOAT_EDGE_GRAB - width;
  const maxX = Math.max(minX, vw - FLOAT_EDGE_GRAB);
  const minY = 0;
  const maxY = Math.max(0, vh - FLOAT_TITLE_GRAB);
  const nextX = Number.isFinite(Number(x)) ? Number(x) : Math.max(8, vw - width - 24);
  const nextY = Number.isFinite(Number(y)) ? Number(y) : 72;
  return {
    x: Math.round(Math.min(Math.max(minX, nextX), maxX)),
    y: Math.round(Math.min(Math.max(minY, nextY), maxY)),
  };
}

/** Place a preview so its title bar sits under the drop point. */
export function placeProjectArtFloatAtDrop({
  clientX,
  clientY,
  w,
  viewportW = 1280,
  viewportH = 800,
} = {}) {
  return clampProjectArtFloatPosition({
    x: Number(clientX) - FLOAT_DROP_OFFSET_X,
    y: Number(clientY) - FLOAT_DROP_OFFSET_Y,
    w,
    viewportW,
    viewportH,
  });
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

function cloneWindow(win) {
  return win ? { ...win, item: win.item ? { ...win.item } : null } : null;
}

function focusedWindow() {
  return windows.find((win) => win.id === focusedId) || windows[windows.length - 1] || null;
}

function publicState() {
  const focused = focusedWindow();
  const geo = focused || lastGeometry;
  return {
    visible: windows.length > 0,
    item: focused?.item || lastClosedItem,
    armRegion: Boolean(focused?.armRegion),
    windowId: focused?.id || null,
    restoreNonce: focused?.restoreNonce || 0,
    w: geo.w,
    h: geo.h,
    x: geo.x,
    y: geo.y,
    windows: windows.map(cloneWindow),
  };
}

function emit() {
  state = publicState();
  for (const listener of LISTENERS) {
    try { listener(state); } catch { /* ignore */ }
  }
}

function defaultFloatX(w) {
  const vw = typeof window !== 'undefined' && Number(window.innerWidth)
    ? Number(window.innerWidth)
    : 1280;
  return Math.max(8, Math.round(vw - (Number(w) || FLOAT_W_DEFAULT) - 24));
}

function cascadePosition(index, geo) {
  const baseX = Number.isFinite(Number(geo.x)) ? Number(geo.x) : null;
  const baseY = Number.isFinite(Number(geo.y)) ? Number(geo.y) : 72;
  if (index <= 0) return { x: baseX, y: baseY };
  const originX = baseX == null ? defaultFloatX(geo.w) : baseX;
  const step = FLOAT_CASCADE * index;
  return {
    x: originX + step,
    y: baseY + step,
  };
}

let lastGeometry = loadGeometry();
let lastClosedItem = null;
let windows = [];
let focusedId = null;
let nextWindowSeq = 1;
let state = publicState();

export function getProjectArtFloatState() {
  return state;
}

export function getProjectArtFloatWindows() {
  return state.windows;
}

export function subscribeProjectArtFloat(listener) {
  LISTENERS.add(listener);
  return () => LISTENERS.delete(listener);
}

/** Register a callback invoked after a successful open (one active handler). */
export function setProjectArtFloatOpenedHandler(fn) {
  openedHandler = typeof fn === 'function' ? fn : null;
}

export function focusProjectArtFloat(windowId) {
  const id = String(windowId || '');
  if (!id || !windows.some((win) => win.id === id)) return state;
  if (focusedId === id) return state;
  focusedId = id;
  emit();
  return state;
}

function dropPlacement(options, geo) {
  if (!Number.isFinite(Number(options?.clientX)) || !Number.isFinite(Number(options?.clientY))) {
    return null;
  }
  const vw = typeof window !== 'undefined' && Number(window.innerWidth)
    ? Number(window.innerWidth)
    : 1280;
  const vh = typeof window !== 'undefined' && Number(window.innerHeight)
    ? Number(window.innerHeight)
    : 800;
  return placeProjectArtFloatAtDrop({
    clientX: options.clientX,
    clientY: options.clientY,
    w: geo.w,
    viewportW: vw,
    viewportH: vh,
  });
}

/**
 * Open a floating preview for this library item or staged URL ref.
 * A second image opens another window. The same image raises the existing window.
 * Drop coordinates place the window under the cursor.
 * @param {object} item
 * @param {{ armRegion?: boolean, clientX?: number, clientY?: number }} [options]
 */
export function openProjectArtFloat(item, options = {}) {
  const snap = snapshotFloatItem(item);
  if (!snap) return state;
  const existing = windows.find((win) => win.item?.id === snap.id);
  if (existing) {
    existing.item = snap;
    existing.armRegion = Boolean(options?.armRegion) || existing.armRegion;
    existing.restoreNonce = (existing.restoreNonce || 0) + 1;
    const dropped = dropPlacement(options, existing);
    if (dropped) {
      existing.x = dropped.x;
      existing.y = dropped.y;
    }
    focusedId = existing.id;
    emit();
    try { openedHandler?.(state); } catch { /* ignore */ }
    return state;
  }

  const dropped = dropPlacement(options, lastGeometry);
  const placed = dropped || cascadePosition(windows.length, lastGeometry);
  const win = {
    id: `paf_${nextWindowSeq++}`,
    item: snap,
    armRegion: Boolean(options?.armRegion),
    restoreNonce: 0,
    w: lastGeometry.w,
    h: lastGeometry.h,
    x: placed.x,
    y: placed.y,
  };
  windows = [...windows, win];
  focusedId = win.id;
  emit();
  try { openedHandler?.(state); } catch { /* ignore */ }
  return state;
}

export function closeProjectArtFloat(windowId) {
  const id = windowId != null ? String(windowId) : focusedId;
  const closing = windows.find((win) => win.id === id) || focusedWindow();
  if (!closing) {
    if (!state.visible) return state;
    return state;
  }
  lastClosedItem = closing.item;
  lastGeometry = {
    w: closing.w,
    h: closing.h,
    x: closing.x,
    y: closing.y,
  };
  saveGeometry(lastGeometry);
  windows = windows.filter((win) => win.id !== closing.id);
  focusedId = windows[windows.length - 1]?.id || null;
  emit();
  return state;
}

export function closeAllProjectArtFloats() {
  if (!windows.length) return state;
  const last = focusedWindow() || windows[windows.length - 1];
  if (last) {
    lastClosedItem = last.item;
    lastGeometry = { w: last.w, h: last.h, x: last.x, y: last.y };
    saveGeometry(lastGeometry);
  }
  windows = [];
  focusedId = null;
  emit();
  return state;
}

export function updateProjectArtFloatGeometry(geo = {}, windowId) {
  const id = windowId != null ? String(windowId) : focusedId;
  const win = windows.find((entry) => entry.id === id);
  const target = win || null;
  const current = target || lastGeometry;
  const nextGeo = {
    x: geo.x != null ? Math.round(Number(geo.x)) : current.x,
    y: geo.y != null ? Math.max(0, Math.round(Number(geo.y))) : current.y,
    w: geo.w != null ? clampFloatWidth(geo.w) : current.w,
    h: geo.h != null ? clampFloatHeight(geo.h) : current.h,
  };
  if (
    nextGeo.x === current.x
    && nextGeo.y === current.y
    && nextGeo.w === current.w
    && nextGeo.h === current.h
  ) {
    return state;
  }
  if (target) {
    target.x = nextGeo.x;
    target.y = nextGeo.y;
    target.w = nextGeo.w;
    target.h = nextGeo.h;
  }
  lastGeometry = { ...nextGeo };
  saveGeometry(lastGeometry);
  emit();
  return state;
}

export function __testResetProjectArtFloat() {
  lastGeometry = loadGeometry();
  lastClosedItem = null;
  windows = [];
  focusedId = null;
  nextWindowSeq = 1;
  emit();
}
