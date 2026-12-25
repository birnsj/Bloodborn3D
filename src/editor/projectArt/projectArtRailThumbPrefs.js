/** Persisted thumbnail size for compact Project Art left rails. */

export const PROJECT_ART_RAIL_THUMB_KEY = 'bloodbound.editor.projectArt.railThumbSize.v1';
export const PROJECT_ART_RAIL_THUMB_MIN = 40;
/** Storage ceiling. The slider max is the measured gallery width so one image can fill the panel. */
export const PROJECT_ART_RAIL_THUMB_MAX = 4096;
export const PROJECT_ART_RAIL_THUMB_DEFAULT = 48;
export const PROJECT_ART_RAIL_THUMB_STEP = 1;
/** Used until the gallery width is measured. */
export const PROJECT_ART_RAIL_THUMB_FALLBACK_MAX = 128;

/**
 * @param {unknown} n
 * @returns {number}
 */
export function clampProjectArtRailThumbSize(n) {
  return clampProjectArtRailThumbSizeToMax(n, PROJECT_ART_RAIL_THUMB_MAX);
}

/**
 * @param {unknown} n
 * @param {unknown} max
 * @returns {number}
 */
export function clampProjectArtRailThumbSizeToMax(n, max) {
  const v = Number(n);
  if (!Number.isFinite(v)) return PROJECT_ART_RAIL_THUMB_DEFAULT;
  const hi = Number(max);
  const ceiling = Number.isFinite(hi) && hi > 0
    ? Math.max(PROJECT_ART_RAIL_THUMB_MIN, Math.round(hi))
    : PROJECT_ART_RAIL_THUMB_MAX;
  return Math.min(
    ceiling,
    Math.max(PROJECT_ART_RAIL_THUMB_MIN, Math.round(v)),
  );
}

/**
 * Slider max: one thumbnail fills the measured gallery width.
 * @param {unknown} width
 * @returns {number}
 */
export function projectArtRailFillMax(width) {
  const w = Math.floor(Number(width));
  if (!Number.isFinite(w) || w <= 0) return PROJECT_ART_RAIL_THUMB_FALLBACK_MAX;
  return clampProjectArtRailThumbSizeToMax(w, PROJECT_ART_RAIL_THUMB_MAX);
}

/**
 * @param {unknown} saved
 * @param {unknown} fillMax
 * @returns {number}
 */
export function displayProjectArtRailThumbSize(saved, fillMax) {
  return clampProjectArtRailThumbSizeToMax(saved, fillMax);
}

export function loadProjectArtRailThumbSize() {
  try {
    const raw = localStorage.getItem(PROJECT_ART_RAIL_THUMB_KEY);
    if (raw == null || raw === '') return PROJECT_ART_RAIL_THUMB_DEFAULT;
    return clampProjectArtRailThumbSize(JSON.parse(raw));
  } catch {
    return PROJECT_ART_RAIL_THUMB_DEFAULT;
  }
}

/**
 * @param {unknown} size
 * @returns {number}
 */
export function saveProjectArtRailThumbSize(size) {
  const next = clampProjectArtRailThumbSize(size);
  try {
    localStorage.setItem(PROJECT_ART_RAIL_THUMB_KEY, JSON.stringify(next));
  } catch {
    // quota / private mode
  }
  return next;
}
