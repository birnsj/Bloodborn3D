import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  SINGLE_FRAME_FLIPBOOK,
  flipbookFromSpriteSheet,
  flipbookUsesSheetGrid,
  lifetimeFps,
  patchFlipbook,
  texturePickPatch,
} from '../particles/particleSpriteSheet.js';
import { flipbookUvRect, normalizeFlipbook } from '../particles/particleEmitterDefinition.js';
import { HELP_CONTENT } from '../ui/hoverHelp/helpContent.js';

const read = (rel) => fs.readFileSync(new URL(rel, import.meta.url), 'utf8');
const floaty = { id: 'tex_particle_rp_floaty_64', meta: { spriteSheet: { columns: 7, rows: 7, frameCount: 48 } } };
const stills = { id: 'tex_particle_rp_random_selection', meta: { spriteSheet: { columns: 3, rows: 1, fps: 0 } } };
const sparkle = { id: 'tex_particle_spark_01', meta: {} };
const emitter = { lifetimeMin: 1, lifetimeMax: 2, flipbook: SINGLE_FRAME_FLIPBOOK };

describe('Visual FX flipbooks from sprite-sheet textures', () => {
  it('copies the grid and plays every frame once over the average lifetime when the sheet has no speed', () => {
    expect(lifetimeFps(48, emitter)).toBe(32);
    expect(flipbookFromSpriteSheet(floaty.meta.spriteSheet, emitter))
      .toEqual({ columns: 7, rows: 7, frameCount: 48, startFrame: 0, fps: 32, loop: true });
  });

  it('uses the sheet speed when it has one, and fps 0 for stills', () => {
    expect(flipbookFromSpriteSheet({ columns: 4, rows: 4, fps: 24 }, emitter).fps).toBe(24);
    expect(flipbookFromSpriteSheet(stills.meta.spriteSheet, emitter, { startFrame: 2 }))
      .toMatchObject({ columns: 3, rows: 1, frameCount: 3, fps: 0, startFrame: 2 });
  });

  it('picking a sheet copies its grid; leaving it for a single image resets only an unchanged grid', () => {
    const picked = texturePickPatch(emitter, floaty, null);
    expect(picked).toMatchObject({ textureAssetId: floaty.id, flipbook: { columns: 7, rows: 7, frameCount: 48 } });
    const onSheet = { ...emitter, textureAssetId: floaty.id, flipbook: picked.flipbook };
    expect(texturePickPatch(onSheet, sparkle, floaty)).toEqual({ textureAssetId: sparkle.id, flipbook: { ...SINGLE_FRAME_FLIPBOOK } });
    const handMade = { ...onSheet, flipbook: normalizeFlipbook({ columns: 4, rows: 4 }) };
    expect(texturePickPatch(handMade, sparkle, floaty)).toEqual({ textureAssetId: sparkle.id });
    expect(texturePickPatch(onSheet, null, floaty).textureAssetId).toBeNull();
  });

  it('tells when the emitter no longer uses the texture grid ("Use texture grid")', () => {
    expect(flipbookUsesSheetGrid(flipbookFromSpriteSheet(floaty.meta.spriteSheet, emitter), floaty.meta.spriteSheet)).toBe(true);
    expect(flipbookUsesSheetGrid(normalizeFlipbook({ columns: 7, rows: 7 }), floaty.meta.spriteSheet)).toBe(false);
    expect(flipbookUsesSheetGrid(SINGLE_FRAME_FLIPBOOK, null)).toBe(false);
  });

  it('a new grid plays every cell from the first (the old one-frame bug)', () => {
    const one = normalizeFlipbook({});
    expect(one.frameCount).toBe(1);
    const grid = patchFlipbook(patchFlipbook(one, { columns: 7 }), { rows: 7 });
    expect(grid).toMatchObject({ columns: 7, rows: 7, frameCount: 49, startFrame: 0 });
    expect(patchFlipbook(grid, { fps: 12 }).frameCount).toBe(49);
    expect(patchFlipbook(grid, { frameCount: 48 }).frameCount).toBe(48);
  });

  it('the copied flipbook animates through the sheet in the simulation', () => {
    const fb = flipbookFromSpriteSheet(floaty.meta.spriteSheet, emitter);
    const frames = [0, 0.5, 1.0, 1.49].map((age) => flipbookUvRect(fb, age).frame);
    expect(frames).toEqual([0, 16, 32, 47]);
  });
});

describe('Visual FX flipbook fields wiring', () => {
  const form = read('../editor/particles/ParticleDefinitionForm.jsx');
  const fields = read('../editor/particles/ParticleFlipbookFields.jsx');

  it('the emitter form uses the flipbook fields and records one-click edits as undo steps', () => {
    expect(form).toMatch(/<ParticleFlipbookFields/);
    expect(form).toMatch(/onGestureBegin\?\.\(\);\s*onChange\(next\);\s*onGestureCommit\?\.\(next\);/);
    expect(fields).toMatch(/commitEmitter\(texturePickPatch\(/);
    expect(fields).toMatch(/commitEmitter\(\{ flipbook: flipbookFromSpriteSheet\(sheet, em\) \}\)/);
  });

  it('every new control has hover help', () => {
    for (const id of ['particle.texture', 'particle.flipbook', 'particle.flipbookFrames', 'particle.flipbookLoop', 'particle.useTextureGrid']) {
      expect(HELP_CONTENT[id], id).toBeTruthy();
      expect(fields).toMatch(new RegExp(`helpProps\\('${id.replace('.', '\\.')}'\\)`));
    }
  });
});
