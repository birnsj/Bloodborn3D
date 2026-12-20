/**
 * Emitter flipbooks from sprite-sheet textures (texture meta `spriteSheet`). Pure.
 *
 * Picking a sheet texture copies its grid into the emitter, so an effect keeps playing the same
 * way if the sheet record is edited later ("Use texture grid" copies it again). Playback is Fixed
 * fps: the sheet's own speed, 0 for stills, or — when the sheet has no preferred speed — the speed
 * that plays every frame once over the emitter's average particle lifetime.
 */
import { normalizeSpriteSheet, spriteSheetOfTexture } from '../assets/spriteSheet.js';
import { normalizeFlipbook } from './particleEmitterDefinition.js';

export const SINGLE_FRAME_FLIPBOOK = Object.freeze(normalizeFlipbook({}));

/** Fps that plays `frameCount` frames once over the emitter's average lifetime (1..120). */
export function lifetimeFps(frameCount, emitter = {}) {
  const lo = Number(emitter.lifetimeMin);
  const hi = Number(emitter.lifetimeMax);
  const life = Number.isFinite(lo) && Number.isFinite(hi) && lo + hi > 0 ? (lo + hi) / 2 : 1;
  return Math.min(120, Math.max(1, Math.round(frameCount / life)));
}

/** The emitter flipbook for a sheet (single frame when `sheet` is not one). */
export function flipbookFromSpriteSheet(sheet, emitter = {}, { startFrame = 0 } = {}) {
  const s = normalizeSpriteSheet(sheet);
  if (!s) return { ...SINGLE_FRAME_FLIPBOOK };
  const fps = s.fps === null ? lifetimeFps(s.frameCount, emitter) : s.fps;
  return normalizeFlipbook({
    columns: s.columns,
    rows: s.rows,
    frameCount: s.frameCount,
    startFrame,
    fps,
    loop: true,
  });
}

/** True when the flipbook's grid (columns, rows, frame count) is the sheet's. */
export function flipbookUsesSheetGrid(flipbook, sheet) {
  const s = normalizeSpriteSheet(sheet);
  if (!s) return false;
  const fb = normalizeFlipbook(flipbook);
  return fb.columns === s.columns && fb.rows === s.rows && fb.frameCount === s.frameCount;
}

/**
 * Emitter patch for picking `nextEntry` as the texture (registry entry or catalog asset, or null
 * for the soft disc). A sheet copies its grid; leaving a sheet for a single image resets the grid,
 * but only when the emitter still used that sheet's grid (a hand-made grid is kept).
 */
export function texturePickPatch(emitter, nextEntry, prevEntry) {
  const textureAssetId = nextEntry?.id || null;
  const next = spriteSheetOfTexture(nextEntry);
  if (next) return { textureAssetId, flipbook: flipbookFromSpriteSheet(next, emitter) };
  const prev = spriteSheetOfTexture(prevEntry);
  if (prev && flipbookUsesSheetGrid(emitter?.flipbook, prev)) {
    return { textureAssetId, flipbook: { ...SINGLE_FRAME_FLIPBOOK } };
  }
  return { textureAssetId };
}

/** `{ [textureId]: spriteSheet }` for the sheet textures among registry entries / catalog assets. */
export function spriteSheetsById(entries = []) {
  const out = {};
  for (const entry of entries) {
    const sheet = spriteSheetOfTexture(entry);
    if (entry?.id && sheet) out[entry.id] = sheet;
  }
  return out;
}

/**
 * Make a generated emitter's flipbook match its sprite-sheet texture: the grid and frame count always
 * come from the sheet (a model's numbers are not trusted); the sheet's fps wins when it has one,
 * otherwise a positive generated fps is kept, else every frame plays once per lifetime. A generated
 * first frame is kept when it is in range (it picks the still on a stills sheet). Emitters with a
 * locked flipbook, or a texture that is not a sheet, are returned unchanged.
 */
export function fitFlipbookToTexture(emitter, sheetsById = {}) {
  if (!emitter || emitter.parameterLocks?.includes?.('flipbook')) return emitter;
  const sheet = normalizeSpriteSheet(sheetsById?.[emitter.textureAssetId]);
  if (!sheet) return emitter;
  const fb = normalizeFlipbook(emitter.flipbook);
  const startFrame = fb.startFrame < sheet.frameCount ? fb.startFrame : 0;
  const fps = sheet.fps !== null ? sheet.fps : fb.fps > 0 ? fb.fps : lifetimeFps(sheet.frameCount, emitter);
  return {
    ...emitter,
    flipbook: normalizeFlipbook({
      columns: sheet.columns,
      rows: sheet.rows,
      frameCount: sheet.frameCount,
      startFrame,
      fps,
      loop: fb.loop,
    }),
  };
}

/** `fitFlipbookToTexture` on every emitter of a particle system definition. */
export function fitEffectFlipbooks(definition, sheetsById = {}) {
  if (!definition?.emitters?.length || !Object.keys(sheetsById || {}).length) return definition;
  return { ...definition, emitters: definition.emitters.map((em) => fitFlipbookToTexture(em, sheetsById)) };
}

/**
 * Apply a flipbook field change. A new grid plays every cell from the first (otherwise a frame
 * count left from the old grid would keep showing one frame).
 */
export function patchFlipbook(flipbook, patch) {
  const fb = normalizeFlipbook(flipbook);
  const next = { ...fb, ...patch };
  const gridChanged = (patch.columns !== undefined && Math.round(patch.columns) !== fb.columns)
    || (patch.rows !== undefined && Math.round(patch.rows) !== fb.rows);
  if (gridChanged && patch.frameCount === undefined) {
    next.frameCount = Math.round(next.columns) * Math.round(next.rows);
    next.startFrame = 0;
  }
  return normalizeFlipbook(next);
}
