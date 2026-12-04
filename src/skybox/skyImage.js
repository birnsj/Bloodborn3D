/**
 * Skybox images that are not HDR/EXR (plain data helpers, no three.js).
 *
 * A PNG or JPG becomes a Skybox image only when the author marks it (texture meta `skyImage`,
 * set in the Texture inspector). Without that mark, the many PNG textures in a project would all
 * appear in the Skybox picker. A sky image must be an equirectangular panorama, which is 2:1.
 */

export const SKY_PANORAMA_ASPECT = 2;
/** Allowed deviation from 2:1 (5%) before the inspector warns. The image is never cropped or stretched. */
export const SKY_PANORAMA_ASPECT_TOLERANCE = 0.05;

/** True for file names the sky image loader handles (PNG, JPG, JPEG). */
/**
 * Runtime URLs carry a cache-buster (`?v=…`), so the extension is read from the path only.
 * Without this, a JPG in the editor fell through to the HDR loader and showed the studio fallback.
 */
export function isLdrSkyImagePath(pathOrName = '') {
  return /\.(png|jpe?g)$/i.test(stripQueryAndHash(pathOrName));
}

function stripQueryAndHash(value) {
  return String(value).split(/[?#]/)[0];
}

/** True when width:height is within tolerance of 2:1. Unknown sizes return false. */
export function isPanoramaAspect(width, height) {
  const w = Number(width);
  const h = Number(height);
  if (!(w > 0) || !(h > 0)) return false;
  return Math.abs((w / h) - SKY_PANORAMA_ASPECT) / SKY_PANORAMA_ASPECT <= SKY_PANORAMA_ASPECT_TOLERANCE;
}
