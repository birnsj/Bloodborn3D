import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { assetsFixtureDir } from './helpers/fixturePaths.js';
import { isSpriteSheetTexture, spriteSheetOfTexture } from '../assets/spriteSheet.js';

const FLIPBOOK_FOLDER = 'Engine Content/Textures/Particles/Flipbooks';
const CATEGORIES = ['Fire', 'Smoke and Gas', 'Combat'];
const registry = JSON.parse(readFileSync(path.join(assetsFixtureDir, 'registry.json'), 'utf8'));
const entries = registry.assets.filter(
  (a) => a.kind === 'texture' && a.tags?.includes('unity') && a.tags?.includes('flipbook'),
);

function pngsIn(folder) {
  return readdirSync(path.join(assetsFixtureDir, ...folder.split('/')))
    .filter((name) => name.endsWith('.png'))
    .sort();
}

describe('Unity Labs VFX flipbooks (Engine Content)', () => {
  it('registers Flipbooks and the particle categories under it', () => {
    expect(registry.folders).toContain(FLIPBOOK_FOLDER);
    for (const category of CATEGORIES) {
      expect(registry.folders).toContain(`${FLIPBOOK_FOLDER}/${category}`);
    }
  });

  it('ships the CC0 set with particle ids so Visual FX lists them', () => {
    expect(entries).toHaveLength(28);
    expect(entries.every((a) => a.id.startsWith('tex_particle_unity_'))).toBe(true);
    expect(entries.every((a) => a.tags?.includes('cc0') && a.tags?.includes('particle'))).toBe(true);
    expect(entries.every((a) => /^CC0 1\.0/.test(a.meta?.license || ''))).toBe(true);
    expect(new Set(entries.map((a) => a.id)).size).toBe(entries.length);
  });

  it('puts sheets in Flipbooks / Fire, Smoke and Gas, and Combat', () => {
    const counts = Object.fromEntries(CATEGORIES.map((c) => [c, 0]));
    for (const entry of entries) {
      expect(CATEGORIES.some((c) => entry.folder === `${FLIPBOOK_FOLDER}/${c}`)).toBe(true);
      expect(entry.tags).toContain('flipbook');
      expect(isSpriteSheetTexture(entry)).toBe(true);
      const category = entry.folder.slice(FLIPBOOK_FOLDER.length + 1);
      counts[category] += 1;
    }
    expect(counts).toEqual({ Fire: 11, 'Smoke and Gas': 10, Combat: 7 });
  });

  it('records the Unity sheet grid from the source TGA name', () => {
    const byId = Object.fromEntries(entries.map((a) => [a.id, a]));
    expect(spriteSheetOfTexture(byId.tex_particle_unity_candle_smoke_01))
      .toEqual({ columns: 20, rows: 4, frameCount: 80, fps: null });
    expect(spriteSheetOfTexture(byId.tex_particle_unity_cloud_01))
      .toEqual({ columns: 8, rows: 8, frameCount: 64, fps: null });
    expect(spriteSheetOfTexture(byId.tex_particle_unity_flame_02))
      .toEqual({ columns: 16, rows: 4, frameCount: 64, fps: null });
    expect(spriteSheetOfTexture(byId.tex_particle_unity_flame_02_temperature))
      .toEqual({ columns: 16, rows: 5, frameCount: 80, fps: null });
    expect(spriteSheetOfTexture(byId.tex_particle_unity_flame_03_hollow))
      .toEqual({ columns: 16, rows: 5, frameCount: 80, fps: null });
    expect(spriteSheetOfTexture(byId.tex_particle_unity_small_flame_01))
      .toEqual({ columns: 15, rows: 4, frameCount: 60, fps: null });
    expect(spriteSheetOfTexture(byId.tex_particle_unity_small_flame_01_mini))
      .toEqual({ columns: 15, rows: 4, frameCount: 60, fps: null });
    expect(spriteSheetOfTexture(byId.tex_particle_unity_small_flame_01_smaller))
      .toEqual({ columns: 15, rows: 4, frameCount: 60, fps: null });
    expect(spriteSheetOfTexture(byId.tex_particle_unity_explosion_00))
      .toEqual({ columns: 5, rows: 5, frameCount: 25, fps: null });
    expect(spriteSheetOfTexture(byId.tex_particle_unity_explosion_02_hd))
      .toEqual({ columns: 5, rows: 5, frameCount: 25, fps: null });
  });

  it('keeps category registry paths and PNG files in sync', () => {
    for (const category of CATEGORIES) {
      const folder = `${FLIPBOOK_FOLDER}/${category}`;
      const folderEntries = registry.assets.filter((a) => a.kind === 'texture' && a.folder === folder);
      expect(pngsIn(folder)).toEqual(folderEntries.map((a) => path.posix.basename(a.path)).sort());
      for (const entry of folderEntries) {
        expect(entry.path).toBe(`${entry.folder}/${entry.id}.png`);
        expect(existsSync(path.join(assetsFixtureDir, ...entry.path.split('/'))), entry.path).toBe(true);
      }
    }
  });
});
