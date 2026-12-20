import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { assetsFixtureDir } from './helpers/fixturePaths.js';
import { isSpriteSheetTexture, spriteSheetOfTexture } from '../assets/spriteSheet.js';

const SPRITE_FOLDER = 'Engine Content/Textures/Particles';
const FLIPBOOK_FOLDER = 'Engine Content/Textures/Particles/Flipbooks';
const registry = JSON.parse(readFileSync(path.join(assetsFixtureDir, 'registry.json'), 'utf8'));
const entries = registry.assets.filter(
  (a) => a.kind === 'texture' && a.tags?.includes('rpicster'),
);
const sprites = entries.filter((a) => a.folder === SPRITE_FOLDER);
const flipbooks = entries.filter((a) => a.folder === FLIPBOOK_FOLDER);

describe('RPicster VFX textures (Engine Content)', () => {
  it('registers the Flipbooks folder and drops the old RPicster folder', () => {
    expect(registry.folders).toContain(SPRITE_FOLDER);
    expect(registry.folders).toContain(FLIPBOOK_FOLDER);
    expect(registry.folders).not.toContain('Engine Content/Textures/Particles/RPicster');
  });

  it('ships the CC0 set with particle ids so Visual FX lists them', () => {
    expect(entries.length).toBe(17);
    expect(entries.every((a) => a.id.startsWith('tex_particle_rp_'))).toBe(true);
    expect(entries.every((a) => a.tags?.includes('cc0'))).toBe(true);
    expect(entries.every((a) => /^CC0 1\.0/.test(a.meta?.license || ''))).toBe(true);
    expect(new Set(entries.map((a) => a.id)).size).toBe(entries.length);
  });

  it('puts single-frame sprites in Particles and sheets in Particles/Flipbooks', () => {
    expect(sprites).toHaveLength(13);
    expect(flipbooks).toHaveLength(4);
    expect(sprites.every((a) => !isSpriteSheetTexture(a))).toBe(true);
    expect(flipbooks.every((a) => a.tags?.includes('flipbook') && isSpriteSheetTexture(a))).toBe(true);
  });

  it('records the sprite sheet grid on sheets (stills for Random Selection)', () => {
    const byId = Object.fromEntries(entries.map((a) => [a.id, a]));
    for (const id of ['tex_particle_rp_floaty_32', 'tex_particle_rp_floaty_64', 'tex_particle_rp_floaty_128']) {
      expect(spriteSheetOfTexture(byId[id])).toEqual({ columns: 7, rows: 7, frameCount: 48, fps: null });
    }
    expect(spriteSheetOfTexture(byId.tex_particle_rp_random_selection))
      .toEqual({ columns: 3, rows: 1, frameCount: 3, fps: 0 });
    expect(entries.some((a) => a.meta?.sheetColumns !== undefined)).toBe(false);
  });

  it('keeps Flipbooks registry paths and PNG files in sync', () => {
    const diskFiles = readdirSync(path.join(assetsFixtureDir, ...FLIPBOOK_FOLDER.split('/')))
      .filter((name) => name.endsWith('.png'))
      .sort();
    const folderEntries = registry.assets.filter((a) => a.kind === 'texture' && a.folder === FLIPBOOK_FOLDER);
    expect(diskFiles).toEqual(folderEntries.map((a) => path.posix.basename(a.path)).sort());
    for (const entry of entries) {
      expect(entry.path).toBe(`${entry.folder}/${entry.id}.png`);
      expect(existsSync(path.join(assetsFixtureDir, ...entry.path.split('/'))), entry.path).toBe(true);
    }
  });
});
