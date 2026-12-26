/**
 * Draws a fallback preview of one saved measuring map. The editor prefers the saved PNG.
 */

import {
  MEASURE_SHADE_CELL_EU,
  MEASURE_TILE_EU,
  measureMixedCellColor,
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
  if (texture.style === 'meter') {
    const cells = texture.tileMeters || 16;
    const cell = size / cells;
    const border = Math.max(1, Math.round(cell / 32));
    const labelPx = Math.max(6, Math.round(cell * 0.22));
    ctx.font = `700 ${labelPx}px sans-serif`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'bottom';
    for (let row = 0; row < cells; row += 1) {
      for (let col = 0; col < cells; col += 1) {
        const x = Math.round(col * cell);
        const y = Math.round(row * cell);
        const w = Math.round((col + 1) * cell) - x;
        const h = Math.round((row + 1) * cell) - y;
        ctx.fillStyle = (row + col) % 2 === 0 ? dark : light;
        ctx.fillRect(x, y, w, h);
        ctx.fillStyle = '#6d7380';
        for (let step = 1; step < 10; step += 1) {
          const gx = x + Math.round((step / 10) * w);
          const gy = y + Math.round((step / 10) * h);
          ctx.fillRect(gx, y, 1, h);
          ctx.fillRect(x, gy, w, 1);
        }
        ctx.fillStyle = borderColor;
        ctx.fillRect(x, y, w, border);
        ctx.fillRect(x, y + h - border, w, border);
        ctx.fillRect(x, y, border, h);
        ctx.fillRect(x + w - border, y, border, h);
        ctx.fillStyle = ink;
        ctx.fillText('1M', x + border + 1, y + h - border - 1);
      }
    }
    return canvas;
  }
  const cells = MEASURE_TILE_EU / MEASURE_SHADE_CELL_EU;
  for (let row = 0; row < cells; row += 1) {
    for (let col = 0; col < cells; col += 1) {
      const x = Math.round((col / cells) * size);
      const y = Math.round((row / cells) * size);
      const w = Math.round(((col + 1) / cells) * size) - x;
      const h = Math.round(((row + 1) / cells) * size) - y;
      ctx.fillStyle = measureMixedCellColor(texture, col, row);
      ctx.fillRect(x, y, w, h);
    }
  }

  const border = Math.max(2, size / 128);
  ctx.fillStyle = borderColor;
  ctx.fillRect(0, 0, size, border);
  ctx.fillRect(0, size - border, size, border);
  ctx.fillRect(0, 0, border, size);
  ctx.fillRect(size - border, 0, border, size);

  const labels = measureTextureLabels(texture);
  const titlePx = Math.max(10, Math.round(size / 7));
  const bodyPx = Math.max(7, Math.round(size / 16));
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const write = (text, y) => {
    ctx.fillStyle = light;
    for (const dx of [-1, 0, 1]) {
      for (const dy of [-1, 0, 1]) {
        if (dx || dy) ctx.fillText(text, size / 2 + dx, y + dy);
      }
    }
    ctx.fillStyle = ink;
    ctx.fillText(text, size / 2, y);
  };
  ctx.font = `700 ${titlePx}px sans-serif`;
  write(labels[0], size * 0.38);
  ctx.font = `600 ${bodyPx}px sans-serif`;
  write(labels[1], size * 0.5);
  write(labels[2], size * 0.58);
  write(labels[3], size * 0.66);
  return canvas;
}
