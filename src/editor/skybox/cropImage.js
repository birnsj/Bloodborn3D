import { panoramaCropRect } from '../../skybox/skyCrop.js';

/**
 * Loads an image and returns the 2:1 band chosen by panoramaCropRect as a PNG.
 * Pixels are copied at full resolution, so the crop never resamples or stretches.
 * @returns {Promise<{ blob: Blob, width: number, height: number }>}
 */
export async function cropImageUrlToPanoramaPng(url, verticalAnchor = 0.5) {
  const img = await loadImage(url);
  const rect = panoramaCropRect(img.naturalWidth, img.naturalHeight, verticalAnchor);
  if (!rect) throw new Error('The image has no readable size');
  const canvas = document.createElement('canvas');
  canvas.width = rect.width;
  canvas.height = rect.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('This browser cannot draw the crop');
  ctx.drawImage(img, rect.x, rect.y, rect.width, rect.height, 0, 0, rect.width, rect.height);
  const blob = await new Promise((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not encode the cropped PNG'))), 'image/png');
  });
  return { blob, width: rect.width, height: rect.height };
}

function loadImage(url) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Could not load ${url}`));
    img.src = url;
  });
}
