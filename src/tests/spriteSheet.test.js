import { describe, expect, it } from 'vitest';
import {
  isSpriteSheetTexture,
  isStillsSpriteSheet,
  normalizeSpriteSheet,
  spriteSheetCellRect,
  spriteSheetLabel,
  spriteSheetOfTexture,
} from '../assets/spriteSheet.js';
import { flipbookUvRect } from '../particles/particleEmitterDefinition.js';

describe('sprite sheet record (texture meta spriteSheet)', () => {
  it('treats missing, malformed and single-cell records as "not a sheet"', () => {
    expect(normalizeSpriteSheet(null)).toBeNull();
    expect(normalizeSpriteSheet([])).toBeNull();
    expect(normalizeSpriteSheet({ columns: 1, rows: 1 })).toBeNull();
    expect(normalizeSpriteSheet({ columns: 'x', rows: 4 })).toBeNull();
  });

  it('clamps the grid to the emitter flipbook limits and defaults frame count to every cell', () => {
    expect(normalizeSpriteSheet({ columns: 7, rows: 7 })).toEqual({ columns: 7, rows: 7, frameCount: 49, fps: null });
    expect(normalizeSpriteSheet({ columns: 200, rows: 2.4 })).toMatchObject({ columns: 64, rows: 2, frameCount: 128 });
    expect(normalizeSpriteSheet({ columns: 4, rows: 4, frameCount: 99 }).frameCount).toBe(16);
    expect(normalizeSpriteSheet({ columns: 4, rows: 4, frameCount: 13 }).frameCount).toBe(13);
  });

  it('keeps fps null (no preference), 0 (stills) or a clamped speed', () => {
    expect(normalizeSpriteSheet({ columns: 2, rows: 1, fps: 0 }).fps).toBe(0);
    expect(normalizeSpriteSheet({ columns: 2, rows: 1, fps: 500 }).fps).toBe(120);
    expect(normalizeSpriteSheet({ columns: 2, rows: 1, fps: '' }).fps).toBeNull();
    expect(isStillsSpriteSheet({ columns: 3, rows: 1, fps: 0 })).toBe(true);
    expect(isStillsSpriteSheet({ columns: 3, rows: 1 })).toBe(false);
  });

  it('reads the record from a texture entry', () => {
    const sheet = { kind: 'texture', meta: { spriteSheet: { columns: 3, rows: 1, fps: 0 } } };
    expect(isSpriteSheetTexture(sheet)).toBe(true);
    expect(spriteSheetOfTexture(sheet)).toEqual({ columns: 3, rows: 1, frameCount: 3, fps: 0 });
    expect(isSpriteSheetTexture({ kind: 'texture', meta: {} })).toBe(false);
  });

  it('numbers cells row-major from the top-left, matching particle flipbook frames', () => {
    const sheet = { columns: 4, rows: 2 };
    expect(spriteSheetCellRect(sheet, 0)).toMatchObject({ x: 0, y: 0, column: 0, row: 0 });
    expect(spriteSheetCellRect(sheet, 5)).toMatchObject({ x: 0.25, y: 0.5, column: 1, row: 1 });
    for (let i = 0; i < 8; i += 1) {
      const cell = spriteSheetCellRect(sheet, i);
      const uv = flipbookUvRect({ ...sheet, fps: 0, startFrame: i }, 0);
      expect(uv.u0).toBeCloseTo(cell.x);
      // Flipbook UVs have v up; the cell rect has y down.
      expect(1 - uv.v1).toBeCloseTo(cell.y);
    }
  });

  it('labels sheets for pickers', () => {
    expect(spriteSheetLabel({ columns: 7, rows: 7 })).toBe('7×7');
    expect(spriteSheetLabel({ columns: 3, rows: 1, fps: 0 })).toBe('3×1 stills');
    expect(spriteSheetLabel({ columns: 4, rows: 4, frameCount: 13 })).toBe('4×4, 13 frames');
    expect(spriteSheetLabel(null)).toBe('');
  });
});
