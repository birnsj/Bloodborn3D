/**
 * Canvas side of Edit Image: draws a recipe (see imageEditRecipe.js). Runs in the browser only and
 * touches no server: the picture never leaves the page until the user saves a new copy.
 */
import {
  MAX_OUTPUT_EDGE,
  applyAdjustments,
  cropPixels,
  normalizeRecipe,
  orientedSize,
} from './imageEditRecipe.js';

function makeCanvas(width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width));
  canvas.height = Math.max(1, Math.round(height));
  return canvas;
}

/** Load an image from a same-origin URL. */
export function loadImage(url) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('This image could not be loaded.'));
    img.src = url;
  });
}

/** The source with flip and rotation applied (full size, so Save never loses detail). */
export function orientImage(img, recipe) {
  const r = normalizeRecipe(recipe);
  const sw = img.naturalWidth || img.width;
  const sh = img.naturalHeight || img.height;
  const o = orientedSize(sw, sh, r.rotate);
  const canvas = makeCanvas(o.width, o.height);
  const ctx = canvas.getContext('2d');
  ctx.save();
  ctx.translate(o.width / 2, o.height / 2);
  // Calls apply last-to-first: the flip hits the picture first, then the turn.
  ctx.rotate((r.rotate * Math.PI) / 180);
  ctx.scale(r.flipH ? -1 : 1, r.flipV ? -1 : 1);
  ctx.drawImage(img, -sw / 2, -sh / 2);
  ctx.restore();
  return canvas;
}

/** `img` redrawn at exactly `width` x `height` (used to bring a 4x upscale back to 2x). */
export function resizeImage(img, width, height) {
  const out = makeCanvas(width, height);
  const ctx = out.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, out.width, out.height);
  return out;
}

/** A smaller copy for the live preview, so dragging sliders stays fast on large textures. */
export function shrinkCanvas(canvas, maxEdge) {
  const longest = Math.max(canvas.width, canvas.height);
  if (longest <= maxEdge) return canvas;
  const k = maxEdge / longest;
  const out = makeCanvas(canvas.width * k, canvas.height * k);
  const ctx = out.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(canvas, 0, 0, out.width, out.height);
  return out;
}

/**
 * Crop, resize and adjust an already-oriented canvas.
 * Crop is read as fractions, so the same recipe works on a full-size or a preview-size canvas.
 */
export function renderFromOriented(oriented, recipe) {
  const r = normalizeRecipe(recipe);
  const c = cropPixels(oriented.width, oriented.height, r.crop);
  const outW = r.resize ? r.resize.width : c.w;
  const outH = r.resize ? r.resize.height : c.h;
  if (outW > MAX_OUTPUT_EDGE || outH > MAX_OUTPUT_EDGE) {
    throw new Error(`The result would be larger than ${MAX_OUTPUT_EDGE}px on a side.`);
  }
  const out = makeCanvas(outW, outH);
  const ctx = out.getContext('2d', { willReadFrequently: true });
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(oriented, c.x, c.y, c.w, c.h, 0, 0, out.width, out.height);
  if (r.brightness !== 0 || r.contrast !== 0 || r.saturation !== 0) {
    const pixels = ctx.getImageData(0, 0, out.width, out.height);
    applyAdjustments(pixels.data, r);
    ctx.putImageData(pixels, 0, 0);
  }
  return out;
}

export function canvasToFile(canvas, mime, fileName, quality = 0.95) {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob) {
        reject(new Error('The browser could not encode the edited image.'));
        return;
      }
      resolve(new File([blob], fileName, { type: mime }));
    }, mime, mime === 'image/jpeg' ? quality : undefined);
  });
}
