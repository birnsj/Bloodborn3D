/**
 * The Sprite Sheet section's editable copy of a texture's `spriteSheet` record. Pure.
 * A 1×1 draft means "not a sheet": saving it clears the record.
 */
import { SPRITE_SHEET_MAX_CELLS, SPRITE_SHEET_MAX_FPS, normalizeSpriteSheet } from '../../assets/spriteSheet.js';

/** `speed`: 'none' = no preferred speed, 'stills' = separate still images, 'fps' = animation at `fps`. */
export const SHEET_SPEEDS = Object.freeze([
  { id: 'none', label: 'No preferred speed' },
  { id: 'fps', label: 'Animation (fps)' },
  { id: 'stills', label: 'Separate stills' },
]);

const DEFAULT_PREVIEW_FPS = 12;
const STILLS_PREVIEW_FPS = 1.5;

const clampInt = (v, lo, hi) => Math.min(hi, Math.max(lo, Math.round(Number(v) || lo)));

export function draftFromSheet(record) {
  const s = normalizeSpriteSheet(record);
  if (!s) return { columns: 1, rows: 1, frameCount: 1, speed: 'none', fps: DEFAULT_PREVIEW_FPS };
  return {
    columns: s.columns,
    rows: s.rows,
    frameCount: s.frameCount,
    speed: s.fps === null ? 'none' : s.fps === 0 ? 'stills' : 'fps',
    fps: s.fps > 0 ? s.fps : DEFAULT_PREVIEW_FPS,
  };
}

/** Apply a field change; changing the grid resets the frame count to every cell. */
export function patchDraft(draft, patch) {
  const next = { ...draft, ...patch };
  next.columns = clampInt(next.columns, 1, SPRITE_SHEET_MAX_CELLS);
  next.rows = clampInt(next.rows, 1, SPRITE_SHEET_MAX_CELLS);
  const cells = next.columns * next.rows;
  const gridChanged = next.columns !== draft.columns || next.rows !== draft.rows;
  next.frameCount = gridChanged && patch.frameCount === undefined
    ? cells
    : clampInt(next.frameCount, 1, cells);
  next.fps = Math.min(SPRITE_SHEET_MAX_FPS, Math.max(1, Number(next.fps) || DEFAULT_PREVIEW_FPS));
  if (!SHEET_SPEEDS.some((s) => s.id === next.speed)) next.speed = 'none';
  return next;
}

/** The record to save, or null when the draft is not a sheet. */
export function sheetFromDraft(draft) {
  const fps = draft.speed === 'stills' ? 0 : draft.speed === 'fps' ? draft.fps : undefined;
  const record = normalizeSpriteSheet({
    columns: draft.columns,
    rows: draft.rows,
    frameCount: draft.frameCount,
    fps,
  });
  if (!record) return null;
  const { fps: savedFps, ...grid } = record;
  return savedFps === null ? grid : { ...grid, fps: savedFps };
}

export function sameSheet(a, b) {
  return JSON.stringify(normalizeSpriteSheet(a)) === JSON.stringify(normalizeSpriteSheet(b));
}

/** Preview playback speed: the sheet's own, a steady default, or a slow step through stills. */
export function previewFps(draft) {
  if (draft.speed === 'stills') return STILLS_PREVIEW_FPS;
  if (draft.speed === 'fps') return draft.fps;
  return DEFAULT_PREVIEW_FPS;
}

/** One line describing a detection result for the section's status text. */
export function detectionMessage(result) {
  const best = result?.best;
  if (!best) return 'This looks like a single image, not a sprite sheet.';
  const frames = best.frameCount < best.columns * best.rows ? `, ${best.frameCount} frames` : '';
  const how = best.method === 'name' ? 'from the file name'
    : best.method === 'gutters' ? 'empty gaps between frames'
      : best.method === 'edges' ? 'edges between frames'
        : 'the picture shape only';
  return `Found ${best.columns}×${best.rows}${frames} (${best.confidence} confidence, ${how}). Check the grid, then Save.`;
}
