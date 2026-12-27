/**
 * Saved ranges for the image-sky pole fades.
 * Top fade covers the zenith. Bottom fade covers the nadir.
 * Pure data: World Settings, saves, and the runtime bake share these numbers.
 */

/** Largest fade, either pole, as a fraction of panorama V. */
export const SKY_FADE_MAX = 0.5;

/** Missing Top fade keeps the cap that hides the zenith pinch. */
export const SKY_TOP_FADE_DEFAULT = 0.32;

/** Missing Bottom fade leaves the nadir unfaded. */
export const SKY_BOTTOM_FADE_DEFAULT = 0;

/** Inner part of a fade that stays the ring colour, as a fraction of that fade. */
export const SKY_FADE_SOLID_FRACTION = 0.25;

/**
 * @param {unknown} value
 * @param {number} fallback
 */
export function normalizeSkyFade(value, fallback) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(SKY_FADE_MAX, Math.max(0, n));
}

/** Solid cap inside a fade. 0 when the fade itself is 0. */
export function skyFadeSolid(fade) {
  const n = Number(fade);
  if (!Number.isFinite(n) || n <= 0) return 0;
  return Math.min(n, n * SKY_FADE_SOLID_FRACTION);
}
