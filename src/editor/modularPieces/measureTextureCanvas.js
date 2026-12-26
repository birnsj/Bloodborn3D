/**
 * Draws a preview of one saved 1 m measuring tile. Export uses the saved PNG.
 */

import {
  MEASURE_CELL_EU,
  MEASURE_TILE_EU,
  measureTexture,
  measureTextureLabels,
  normalizeGridSettings,
} from '../../materials/modularGridSpec.js';

/** @returns {HTMLCanvasElement|null} */
export function createMeasureTextureCanvas(settings, doc = globalThis.document, maxSizePx = 512) {
  const grid = normalizeGridSettings(settings);
  const texture = measureTexture(grid.measure);
  if (!texture || !doc) return null;
  const canvas = doc.createElement('canvas');
  const size = Math.min(texture.sizePx, maxSizePx);
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const { light, dark, border: borderColor, ink } = texture.shade;
  const cells = MEASURE_TILE_EU / MEASURE_CELL_EU;
  const cellPx = size / cells;
  for (let row = 0; row < cells; row += 1) {
    for (let column = 0; column < cells; column += 1) {
      ctx.fillStyle = (row + column) % 2 === 0 ? light : dark;
      ctx.fillRect(column * cellPx, row * cellPx, cellPx, cellPx);
    }
  }
  const border = Math.max(2, size / 128);
  ctx.strokeStyle = borderColor;
  ctx.lineWidth = border;
  ctx.strokeRect(border / 2, border / 2, size - border, size - border);

  const labels = measureTextureLabels(texture);
  const titlePx = Math.max(10, Math.round(size / 7));
  const bodyPx = Math.max(7, Math.round(size / 16));
  ctx.fillStyle = ink;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `700 ${titlePx}px sans-serif`;
  ctx.fillText(labels[0], size / 2, size * 0.38);
  ctx.font = `600 ${bodyPx}px sans-serif`;
  ctx.fillText(labels[1], size / 2, size * 0.5);
  ctx.fillText(labels[2], size / 2, size * 0.58);
  ctx.fillText(labels[3], size / 2, size * 0.66);
  return canvas;
}
