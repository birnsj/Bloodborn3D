/**
 * Persisted panel sizes for the Sky Scene nest (Content Browser | viewport/assets | Outliner/Details).
 * Fixed CSS widths made the nest feel locked; these drive flex basis while drag sashes resize.
 */

export const SKY_SCENE_LAYOUT_STORAGE_KEY = 'bloodbound.ui.skySceneLayout';

export const DEFAULT_SKY_SCENE_LAYOUT = Object.freeze({
  leftWidth: 240,
  rightWidth: 240,
  assetsHeight: 260,
  outlinerFrac: 0.4,
});

const LEFT_MIN = 160;
const LEFT_MAX = 480;
const RIGHT_MIN = 180;
const RIGHT_MAX = 480;
const ASSETS_MIN = 120;
const ASSETS_MAX = 480;
const OUTLINER_MIN = 0.2;
const OUTLINER_MAX = 0.75;

function clamp(n, lo, hi, fallback) {
  const v = Number(n);
  if (!Number.isFinite(v)) return fallback;
  return Math.min(hi, Math.max(lo, v));
}

export function clampSkySceneLayout(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  return {
    leftWidth: clamp(src.leftWidth, LEFT_MIN, LEFT_MAX, DEFAULT_SKY_SCENE_LAYOUT.leftWidth),
    rightWidth: clamp(src.rightWidth, RIGHT_MIN, RIGHT_MAX, DEFAULT_SKY_SCENE_LAYOUT.rightWidth),
    assetsHeight: clamp(src.assetsHeight, ASSETS_MIN, ASSETS_MAX, DEFAULT_SKY_SCENE_LAYOUT.assetsHeight),
    outlinerFrac: clamp(src.outlinerFrac, OUTLINER_MIN, OUTLINER_MAX, DEFAULT_SKY_SCENE_LAYOUT.outlinerFrac),
  };
}

export function loadSkySceneLayout(storage = globalThis.localStorage) {
  try {
    const raw = storage?.getItem?.(SKY_SCENE_LAYOUT_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_SKY_SCENE_LAYOUT };
    return clampSkySceneLayout(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_SKY_SCENE_LAYOUT };
  }
}

export function saveSkySceneLayout(layout, storage = globalThis.localStorage) {
  const next = clampSkySceneLayout(layout);
  try {
    storage?.setItem?.(SKY_SCENE_LAYOUT_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // private mode / quota — sizes still work for the session
  }
  return next;
}
