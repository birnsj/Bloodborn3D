import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { assetsFixtureDir } from './helpers/fixturePaths.js';
import { decodePngRgba } from './helpers/pngCoverage.js';
import { flipbookSitsOnCellBottom, flipbookVisibleBottomGap } from '../particles/particleFlipbookAnchor.js';

const registry = JSON.parse(readFileSync(path.join(assetsFixtureDir, 'registry.json'), 'utf8'));

function sheetAnchor(id) {
  const entry = registry.assets.find((asset) => asset.id === id);
  const full = path.join(assetsFixtureDir, ...entry.path.split('/'));
  const { width, height, rgba } = decodePngRgba(full);
  return flipbookSitsOnCellBottom(rgba, width, height, entry.meta.spriteSheet);
}

describe('particle flipbook anchor', () => {
  it('stands flames, candle smoke, and disc smoke on the cell bottom', () => {
    for (const id of [
      'tex_particle_unity_flame_02',
      'tex_particle_unity_flame_03',
      'tex_particle_unity_flame_02_temperature',
      'tex_particle_unity_flame_03_hollow',
      'tex_particle_unity_small_flame_01',
      'tex_particle_unity_small_flame_01_mini',
      'tex_particle_unity_small_flame_01_smaller',
      'tex_particle_unity_candle_smoke_01',
      'tex_particle_unity_disc_smoke_01',
    ]) {
      expect(sheetAnchor(id), id).toBe(true);
    }
  });

  it('keeps centered sheets on the cell centre', () => {
    for (const id of [
      'tex_particle_unity_explosion_00',
      'tex_particle_unity_fire_ball_01',
      'tex_particle_unity_cloud_01',
      'tex_particle_unity_wispy_smoke_01',
      'tex_particle_rp_floaty_128',
      'tex_particle_rp_random_selection',
    ]) {
      expect(sheetAnchor(id), id).toBe(false);
    }
  });

  it('measures the solid base above the faint fringe', () => {
    const entry = registry.assets.find((asset) => asset.id === 'tex_particle_unity_flame_02');
    const full = path.join(assetsFixtureDir, ...entry.path.split('/'));
    const { width, height, rgba } = decodePngRgba(full);
    const gap = flipbookVisibleBottomGap(rgba, width, height, entry.meta.spriteSheet);
    expect(gap).toBeGreaterThan(0.02);
    expect(gap).toBeLessThan(0.06);
    expect(flipbookVisibleBottomGap(rgba, width, height, { columns: 1, rows: 1 })).toBe(0);
  });
});
