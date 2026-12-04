/**
 * Pure crop rule for turning a wider or taller image into a 2:1 sky panorama (no DOM, no canvas).
 *
 * Cropping keeps every pixel at its true shape: nothing is stretched. Width is kept when the
 * image is too tall, and height is kept when it is too wide. The author chooses where the band
 * sits vertically, so the horizon can be picked by hand.
 *
 * A crop does not make the left and right edges meet. A seam can still show when the sky wraps
 * around the scene, and the editor previews it, so the author can judge it.
 */
import { SKY_PANORAMA_ASPECT } from './skyImage.js';

/**
 * @param {number} width source width in pixels
 * @param {number} height source height in pixels
 * @param {number} [verticalAnchor=0.5] 0 = keep the top, 1 = keep the bottom (only used when height is cut)
 * @returns {{ x: number, y: number, width: number, height: number } | null} null when the size is unknown
 */
export function panoramaCropRect(width, height, verticalAnchor = 0.5) {
  const w = Math.floor(Number(width));
  const h = Math.floor(Number(height));
  if (!(w > 0) || !(h > 0)) return null;
  const anchor = Math.min(1, Math.max(0, Number(verticalAnchor) || 0));
  const aspect = w / h;

  if (aspect > SKY_PANORAMA_ASPECT) {
    // Too wide: keep full height, trim the sides equally.
    const cropW = Math.round(h * SKY_PANORAMA_ASPECT);
    return { x: Math.floor((w - cropW) / 2), y: 0, width: cropW, height: h };
  }
  if (aspect < SKY_PANORAMA_ASPECT) {
    // Too tall: keep full width, trim the top and bottom by the anchor.
    const cropH = Math.round(w / SKY_PANORAMA_ASPECT);
    return { x: 0, y: Math.round((h - cropH) * anchor), width: w, height: cropH };
  }
  return { x: 0, y: 0, width: w, height: h };
}
