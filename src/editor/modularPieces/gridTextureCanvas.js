/**
 * Draws a modular grid texture. The canvas covers `periodEu` of surface in both
 * directions; its bottom-left corner is UV (0, 0).
 */

import { gridAssetName, gridTextureLayout, normalizeGridSettings } from '../../materials/modularGridSpec.js';

/** Cells narrower than this cannot hold their own label. */
const MIN_LABELED_CELL_PX = 56;

/** @returns {boolean} false for Solid Color, which has no texture. */
export function drawGridTexture(ctx, settings) {
  const grid = normalizeGridSettings(settings);
  const layout = gridTextureLayout(grid);
  if (!layout) return false;
  const { sizePx, cells, cellPx, pixelsPerEu } = layout;

  ctx.fillStyle = grid.colors.background;
  ctx.fillRect(0, 0, sizePx, sizePx);

  if (grid.style === 'density') {
    ctx.save();
    ctx.globalAlpha = 0.18;
    ctx.fillStyle = grid.colors.line;
    for (let row = 0; row < cells; row += 1) {
      for (let column = 0; column < cells; column += 1) {
        if ((row + column) % 2 === 0) continue;
        const x = Math.round(column * cellPx);
        const y = Math.round(row * cellPx);
        ctx.fillRect(x, y, Math.round((column + 1) * cellPx) - x, Math.round((row + 1) * cellPx) - y);
      }
    }
    ctx.restore();
  }

  ctx.fillStyle = grid.colors.line;
  const both = (start, width) => {
    ctx.fillRect(start, 0, width, sizePx);
    ctx.fillRect(0, start, sizePx, width);
  };
  const minor = Math.max(1, Math.round(grid.lineWidthEu * pixelsPerEu));
  for (let i = 1; i < cells; i += 1) both(Math.round(i * cellPx - minor / 2), minor);
  // Tile edges carry half a major line each, so neighbours join into one full line.
  const half = Math.max(1, Math.round((grid.majorLineWidthEu * pixelsPerEu) / 2));
  both(0, half);
  both(sizePx - half, half);

  if (grid.labels) drawLabels(ctx, grid, layout);
  return true;
}

function drawLabels(ctx, grid, { sizePx, cells, cellPx }) {
  const perCell = cellPx >= MIN_LABELED_CELL_PX;
  const box = perCell ? cellPx : sizePx;
  const count = perCell ? cells : 1;
  const lines = [perCell ? `${grid.spacingEu} eu` : `${grid.spacingEu} eu grid`];
  if (grid.style === 'density') lines.push(`${grid.texelsPerMeter} px/m`);
  const longest = Math.max(...lines.map((line) => line.length));
  const fontPx = Math.max(10, Math.floor(Math.min(box * 0.2, (box * 1.4) / longest)));

  ctx.fillStyle = grid.colors.label;
  ctx.font = `600 ${fontPx}px sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let row = 0; row < count; row += 1) {
    for (let column = 0; column < count; column += 1) {
      const x = (column + 0.5) * box;
      const y = (row + 0.5) * box - ((lines.length - 1) * fontPx * 1.2) / 2;
      lines.forEach((line, i) => ctx.fillText(line, x, y + i * fontPx * 1.2));
    }
  }
}

/**
 * @param {number} [maxSizePx] scales the drawing down for previews; exports omit it.
 * @returns {HTMLCanvasElement|null}
 */
export function createGridTextureCanvas(settings, doc = globalThis.document, maxSizePx = Infinity) {
  const layout = gridTextureLayout(settings);
  if (!layout || !doc) return null;
  const canvas = doc.createElement('canvas');
  canvas.width = Math.min(layout.sizePx, maxSizePx);
  canvas.height = canvas.width;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  if (canvas.width !== layout.sizePx) ctx.scale(canvas.width / layout.sizePx, canvas.width / layout.sizePx);
  drawGridTexture(ctx, settings);
  return canvas;
}

/** PNG ready for texture import. */
export async function renderGridTextureFile(settings) {
  const canvas = createGridTextureCanvas(settings);
  if (!canvas) throw new Error('This browser could not draw the grid texture.');
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (!blob) throw new Error('This browser could not encode the grid texture.');
  return new File([blob], `${gridAssetName(settings)}.png`, { type: 'image/png' });
}
