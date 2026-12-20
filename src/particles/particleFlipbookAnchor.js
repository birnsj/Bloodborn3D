/**
 * Flipbook pivot. A sheet whose art stays on the bottom of every frame is a
 * ground effect: the cell bottom sits on the particle. Other sheets stay centered.
 * Engine-neutral pixel math; no Three.js.
 */

/** Max bottom gap, as a fraction of cell height, for a bottom-anchored sheet. */
export const FLIPBOOK_BOTTOM_GAP = 0.08;

/**
 * Level that reads as the solid base of the art. The faint fringe below this
 * stays under the pivot; the visible base sits on it. A fringe of a few percent
 * of the cell looks seated when the sprite is small and lifts off the pivot
 * once the camera is close and the sprite is large.
 */
export const FLIPBOOK_VISIBLE_BASE = 140;

function pixelOn(rgba, index, useAlpha, level = 18) {
  const a = rgba[index + 3];
  if (useAlpha) return a > level;
  return Math.max(rgba[index], rgba[index + 1], rgba[index + 2]) > level;
}

function sheetUsesAlpha(rgba) {
  for (let i = 3; i < rgba.length; i += 4) {
    if (rgba[i] < 250) return true;
  }
  return false;
}

/**
 * True when every lit frame stays within {@link FLIPBOOK_BOTTOM_GAP} of the cell bottom.
 * Single-frame sprites stay centered.
 */
export function flipbookSitsOnCellBottom(rgba, width, height, flipbook = {}) {
  const columns = Math.max(1, Math.round(Number(flipbook.columns) || 1));
  const rows = Math.max(1, Math.round(Number(flipbook.rows) || 1));
  if (columns * rows < 2) return false;
  if (!rgba || !(width > 0) || !(height > 0)) return false;
  const frameCount = Math.max(
    1,
    Math.min(columns * rows, Math.round(Number(flipbook.frameCount) || columns * rows)),
  );
  const cellW = width / columns;
  const cellH = height / rows;
  if (!(cellW > 0) || !(cellH > 0)) return false;
  const useAlpha = sheetUsesAlpha(rgba);
  let litFrames = 0;
  let maxGap = 0;
  for (let frame = 0; frame < frameCount; frame += 1) {
    const col = frame % columns;
    const row = Math.floor(frame / columns);
    const x0 = Math.round(col * cellW);
    const y0 = Math.round(row * cellH);
    const x1 = Math.round((col + 1) * cellW);
    const y1 = Math.round((row + 1) * cellH);
    let bottom = y0 - 1;
    for (let y = y0; y < y1; y += 1) {
      for (let x = x0; x < x1; x += 1) {
        if (pixelOn(rgba, (y * width + x) * 4, useAlpha)) bottom = y;
      }
    }
    if (bottom < y0) continue;
    litFrames += 1;
    const gap = ((y1 - 1) - bottom) / cellH;
    if (gap > maxGap) maxGap = gap;
  }
  return litFrames > 0 && maxGap <= FLIPBOOK_BOTTOM_GAP;
}

/**
 * Largest gap, as a fraction of cell height, between the cell bottom and the
 * solid base of any frame. 0 when the sheet is not bottom-anchored.
 */
export function flipbookVisibleBottomGap(rgba, width, height, flipbook = {}) {
  if (!flipbookSitsOnCellBottom(rgba, width, height, flipbook)) return 0;
  const columns = Math.max(1, Math.round(Number(flipbook.columns) || 1));
  const rows = Math.max(1, Math.round(Number(flipbook.rows) || 1));
  const frameCount = Math.max(
    1,
    Math.min(columns * rows, Math.round(Number(flipbook.frameCount) || columns * rows)),
  );
  const cellW = width / columns;
  const cellH = height / rows;
  const useAlpha = sheetUsesAlpha(rgba);
  let maxGap = 0;
  for (let frame = 0; frame < frameCount; frame += 1) {
    const col = frame % columns;
    const row = Math.floor(frame / columns);
    const x0 = Math.round(col * cellW);
    const y0 = Math.round(row * cellH);
    const x1 = Math.round((col + 1) * cellW);
    const y1 = Math.round((row + 1) * cellH);
    let bottom = y0 - 1;
    for (let y = y0; y < y1; y += 1) {
      for (let x = x0; x < x1; x += 1) {
        if (pixelOn(rgba, (y * width + x) * 4, useAlpha, FLIPBOOK_VISIBLE_BASE)) bottom = y;
      }
    }
    if (bottom < y0) continue;
    const gap = ((y1 - 1) - bottom) / cellH;
    if (gap > maxGap) maxGap = gap;
  }
  return maxGap;
}
