/**
 * Loads the saved measuring maps once, then keeps only small preview copies.
 * The full PNG is closed after the downscale so a 4096 map is not held in memory.
 */

import {
  MEASURE_CHOICES,
  MEASURE_TEXTURE_FOLDER,
  MEASURE_TEXTURES,
} from '../../materials/modularGridSpec.js';

export const MEASURE_PREVIEW_MAX_PX = 512;
export const MEASURE_THUMB_PX = 36;

const maps = new Map();
const listeners = new Set();
let loadPromise = null;

export function measureTextureUrl(entry) {
  const folder = MEASURE_TEXTURE_FOLDER.split('/').map(encodeURIComponent).join('/');
  return `/assets/${folder}/${entry.textureId}.png`;
}

export function getMeasurePreviewCanvas(measureId) {
  return maps.get(String(measureId))?.previewCanvas || null;
}

export function getMeasureThumbUrl(measureId) {
  return maps.get(String(measureId))?.thumbUrl || null;
}

export function measureMenuOptions() {
  return MEASURE_CHOICES.map((choice) => ({
    value: choice.id,
    label: choice.label,
    thumb: getMeasureThumbUrl(choice.id),
  }));
}

export function subscribeMeasureMaps(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function notify() {
  for (const listener of listeners) listener();
}

function drawScaled(source, size) {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext('2d');
  if (!context) return null;
  context.drawImage(source, 0, 0, size, size);
  return canvas;
}

async function decodeBitmap(blob) {
  if (typeof createImageBitmap === 'function') return createImageBitmap(blob);
  const url = URL.createObjectURL(blob);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    return image;
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function loadOne(entry) {
  const response = await fetch(measureTextureUrl(entry));
  if (!response.ok) return;
  const bitmap = await decodeBitmap(await response.blob());
  const previewSize = Math.min(MEASURE_PREVIEW_MAX_PX, bitmap.width || MEASURE_PREVIEW_MAX_PX);
  const previewCanvas = drawScaled(bitmap, previewSize);
  const thumbCanvas = previewCanvas ? drawScaled(previewCanvas, MEASURE_THUMB_PX) : null;
  bitmap.close?.();
  if (!previewCanvas || !thumbCanvas) return;
  maps.set(entry.id, {
    previewCanvas,
    thumbUrl: thumbCanvas.toDataURL('image/png'),
  });
}

/** Loads each saved map in turn so only one full-size decode is alive at a time. */
export function loadMeasurePreviewMaps() {
  if (loadPromise) return loadPromise;
  loadPromise = (async () => {
    for (const entry of MEASURE_TEXTURES) {
      try {
        await loadOne(entry);
      } catch {
        /* Preview falls back to the drawn tile when a saved map cannot be read. */
      }
    }
    notify();
  })();
  return loadPromise;
}

export function resetMeasurePreviewMaps() {
  maps.clear();
  loadPromise = null;
}
