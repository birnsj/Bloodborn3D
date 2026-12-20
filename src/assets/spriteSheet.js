/**
 * Sprite sheets: a texture whose picture is a grid of frames (texture meta `spriteSheet`).
 * Pure and engine-neutral. The record says what the picture *is* — how many columns and rows,
 * how many cells hold a frame, and an optional playback speed — never how a renderer samples it.
 *
 * Frames are numbered left to right, then top to bottom, starting at the top-left cell (the same
 * order as particle flipbooks, see `flipbookUvRect`).
 *
 * `fps`: null = no preferred speed (users of the sheet pick one); 0 = the cells are separate still
 * images (variants), not an animation; > 0 = the speed the sheet was drawn for.
 */

/** Same limits as particle emitter flipbooks (`normalizeFlipbook`). */
export const SPRITE_SHEET_MAX_CELLS = 64;
export const SPRITE_SHEET_MAX_FPS = 120;

function intIn(value, lo, hi) {
  const n = Math.round(Number(value));
  if (!Number.isFinite(n)) return null;
  return Math.min(hi, Math.max(lo, n));
}

/**
 * Clean a raw `spriteSheet` record. Returns null when it is not a sheet (missing, or a single
 * cell), so callers can treat "no sheet" and "1×1" the same way.
 * @returns {{ columns: number, rows: number, frameCount: number, fps: number|null }|null}
 */
export function normalizeSpriteSheet(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const columns = intIn(raw.columns, 1, SPRITE_SHEET_MAX_CELLS);
  const rows = intIn(raw.rows, 1, SPRITE_SHEET_MAX_CELLS);
  if (!columns || !rows || columns * rows < 2) return null;
  const cells = columns * rows;
  const frameCount = intIn(raw.frameCount ?? cells, 1, cells) ?? cells;
  const fpsRaw = raw.fps;
  const fps = fpsRaw === null || fpsRaw === undefined || fpsRaw === ''
    ? null
    : Math.min(SPRITE_SHEET_MAX_FPS, Math.max(0, Number(fpsRaw) || 0));
  return { columns, rows, frameCount, fps };
}

/** The sheet record of a texture registry entry (or catalog asset), or null. */
export function spriteSheetOfTexture(entry) {
  return normalizeSpriteSheet(entry?.meta?.spriteSheet);
}

export function isSpriteSheetTexture(entry) {
  return spriteSheetOfTexture(entry) !== null;
}

/** True when the sheet's cells are separate still images rather than an animation. */
export function isStillsSpriteSheet(sheet) {
  return normalizeSpriteSheet(sheet)?.fps === 0;
}

/**
 * Cell of frame `index` as fractions of the picture, top-left origin.
 * @returns {{ x: number, y: number, w: number, h: number, column: number, row: number }}
 */
export function spriteSheetCellRect(sheet, index) {
  const s = normalizeSpriteSheet(sheet) || { columns: 1, rows: 1 };
  const cells = s.columns * s.rows;
  const i = ((Math.round(Number(index) || 0) % cells) + cells) % cells;
  const column = i % s.columns;
  const row = Math.floor(i / s.columns);
  return {
    x: column / s.columns,
    y: row / s.rows,
    w: 1 / s.columns,
    h: 1 / s.rows,
    column,
    row,
  };
}

/** Short label for pickers and badges, e.g. "7×7" or "3×1 stills". */
export function spriteSheetLabel(sheet) {
  const s = normalizeSpriteSheet(sheet);
  if (!s) return '';
  const grid = `${s.columns}×${s.rows}`;
  const partial = s.frameCount < s.columns * s.rows ? `, ${s.frameCount} frames` : '';
  return s.fps === 0 ? `${grid} stills${partial}` : `${grid}${partial}`;
}
