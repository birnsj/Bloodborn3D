import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { assetsFixtureDir } from './helpers/fixturePaths.js';
import { isSpriteSheetTexture } from '../assets/spriteSheet.js';

const MAGIC_FOLDER = 'Engine Content/Textures/Particles/Flipbooks/Magic';
const SOURCE_FOLDER = 'Engine Content/Textures';
const SUFFIXES = [
  'main', 'hex', 'ring', 'streak', 'iris', 'cross', 'ghost', 'halo',
  'star4', 'star6', 'star8', 'twinkle', 'nova', 'spark', 'burst',
];
const registry = JSON.parse(readFileSync(path.join(assetsFixtureDir, 'registry.json'), 'utf8'));
const copies = registry.assets.filter(
  (a) => a.kind === 'texture' && a.folder === MAGIC_FOLDER,
);

describe('Lensflare copies as Magic particle textures', () => {
  it('registers Flipbooks / Magic and ships 15 still copies', () => {
    expect(registry.folders).toContain(MAGIC_FOLDER);
    expect(copies).toHaveLength(15);
    expect(copies.map((a) => a.id).sort()).toEqual(
      SUFFIXES.map((s) => `tex_particle_flare_${s}`).sort(),
    );
    expect(copies.every((a) => a.id.startsWith('tex_particle_'))).toBe(true);
    expect(copies.every((a) => a.tags?.includes('particle') && a.tags?.includes('lensflare'))).toBe(true);
    expect(copies.every((a) => a.tags?.includes('cc0') && a.tags?.includes('magic'))).toBe(true);
    expect(copies.every((a) => !isSpriteSheetTexture(a) && !a.meta?.spriteSheet)).toBe(true);
    expect(copies.every((a) => a.meta?.width === 512 && a.meta?.height === 512)).toBe(true);
  });

  it('leaves the original Light Works lensflare textures in Engine Content / Textures', () => {
    for (const suffix of SUFFIXES) {
      const sourceId = `tex_flare_${suffix}`;
      const source = registry.assets.find((a) => a.id === sourceId);
      expect(source, sourceId).toBeTruthy();
      expect(source.folder).toBe(SOURCE_FOLDER);
      expect(source.path).toBe(`${SOURCE_FOLDER}/${sourceId}.png`);
      expect(existsSync(path.join(assetsFixtureDir, ...source.path.split('/')))).toBe(true);
      const copy = copies.find((a) => a.id === `tex_particle_flare_${suffix}`);
      expect(copy.meta?.sourceTextureId).toBe(sourceId);
      const original = readFileSync(path.join(assetsFixtureDir, ...source.path.split('/')));
      const copied = readFileSync(path.join(assetsFixtureDir, ...copy.path.split('/')));
      expect(copied.equals(original)).toBe(true);
    }
  });

  it('keeps Magic registry paths and PNG files in sync', () => {
    const diskFiles = readdirSync(path.join(assetsFixtureDir, ...MAGIC_FOLDER.split('/')))
      .filter((name) => name.endsWith('.png'))
      .sort();
    expect(diskFiles).toEqual(copies.map((a) => path.posix.basename(a.path)).sort());
    for (const entry of copies) {
      expect(entry.path).toBe(`${entry.folder}/${entry.id}.png`);
      expect(existsSync(path.join(assetsFixtureDir, ...entry.path.split('/'))), entry.path).toBe(true);
    }
  });
});
