/** Persisted height of the Level Editor Project Art rail under Content Browser. */

export const LEVEL_PROJECT_ART_SPLIT_KEY = 'bloodbound.editor.levelProjectArt.h.v1';
export const LEVEL_PROJECT_ART_H_DEFAULT = 280;
export const LEVEL_PROJECT_ART_H_MIN = 140;
export const LEVEL_PROJECT_ART_H_MAX = 720;

/**
 * @param {unknown} n
 * @returns {number}
 */
export function clampLevelProjectArtHeight(n) {
  const v = Number(n);
  if (!Number.isFinite(v)) return LEVEL_PROJECT_ART_H_DEFAULT;
  return Math.min(
    LEVEL_PROJECT_ART_H_MAX,
    Math.max(LEVEL_PROJECT_ART_H_MIN, Math.round(v)),
  );
}

export function loadLevelProjectArtHeight() {
  try {
    const raw = localStorage.getItem(LEVEL_PROJECT_ART_SPLIT_KEY);
    if (raw == null || raw === '') return LEVEL_PROJECT_ART_H_DEFAULT;
    return clampLevelProjectArtHeight(JSON.parse(raw));
  } catch {
    return LEVEL_PROJECT_ART_H_DEFAULT;
  }
}

/**
 * @param {number} height
 * @returns {number}
 */
export function saveLevelProjectArtHeight(height) {
  const next = clampLevelProjectArtHeight(height);
  try {
    localStorage.setItem(LEVEL_PROJECT_ART_SPLIT_KEY, JSON.stringify(next));
  } catch {
    // quota / private mode
  }
  return next;
}
