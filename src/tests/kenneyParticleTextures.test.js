import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { assetsFixtureDir } from './helpers/fixturePaths.js';

const FOLDER = 'Engine Content/Textures/Particles';
const registry = JSON.parse(readFileSync(path.join(assetsFixtureDir, 'registry.json'), 'utf8'));
const entries = registry.assets.filter(
  (a) => a.kind === 'texture' && a.folder === FOLDER,
);

describe('Kenney particle textures (Engine Content)', () => {
  it('registers the Particles texture folder', () => {
    expect(registry.folders).toContain(FOLDER);
  });

  it('ships a stable CC0 Kenney set under Engine Content/Textures/Particles', () => {
    const kenney = entries.filter((a) => a.tags?.includes('kenney'));
    expect(kenney.length).toBeGreaterThanOrEqual(80);
    expect(entries.every((a) => a.id.startsWith('tex_particle_'))).toBe(true);
    expect(entries.every((a) => a.tags?.includes('cc0'))).toBe(true);
    expect(new Set(entries.map((a) => a.id)).size).toBe(entries.length);
  });

  // The root Particles folder holds every single-frame CC0 sprite (Kenney + RPicster).
  it('keeps registry paths and PNG files in sync', () => {
    const diskFiles = readdirSync(path.join(assetsFixtureDir, ...FOLDER.split('/')))
      .filter((name) => name.endsWith('.png'))
      .sort();
    expect(diskFiles).toEqual(
      [...entries].map((a) => path.posix.basename(a.path)).sort(),
    );
    for (const entry of entries) {
      expect(entry.path).toBe(`${FOLDER}/${entry.id}.png`);
      expect(existsSync(path.join(assetsFixtureDir, ...entry.path.split('/'))), entry.path).toBe(true);
    }
  });
});
