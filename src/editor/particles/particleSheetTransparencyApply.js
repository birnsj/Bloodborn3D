/**
 * Decode an imported AI particle sheet, knock out the plate, and re-encode PNG.
 * Returns null when nothing needed knocking out or the picture cannot be decoded.
 */
import { hasMeaningfulTransparency, knockOutParticleSheetBackground } from '../../particles/particleSheetTransparency.js';

/** `keepExistingAlpha` leaves a picture alone when it already has a transparent background. */
export async function makeParticleSheetTransparentPng(bytes, { keepExistingAlpha = false } = {}) {
  if (typeof createImageBitmap !== 'function' || typeof document === 'undefined') {
    return null;
  }
  const buf = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes || []);
  if (!buf.length) return null;
  try {
    const bitmap = await createImageBitmap(new Blob([buf]));
    const width = bitmap.width;
    const height = bitmap.height;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) {
      bitmap.close?.();
      return null;
    }
    ctx.drawImage(bitmap, 0, 0);
    bitmap.close?.();
    const image = ctx.getImageData(0, 0, width, height);
    if (keepExistingAlpha && hasMeaningfulTransparency(image.data, width, height)) return null;
    const knocked = knockOutParticleSheetBackground(image.data, width, height);
    if (!knocked.changed) return null;
    image.data.set(knocked.rgba);
    ctx.putImageData(image, 0, 0);
    const blob = await new Promise((resolve) => {
      canvas.toBlob((b) => resolve(b), 'image/png');
    });
    if (!blob) return null;
    return new Uint8Array(await blob.arrayBuffer());
  } catch {
    return null;
  }
}
