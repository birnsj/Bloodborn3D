import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { assetsFixtureDir } from './helpers/fixturePaths.js';
import { normalizeMaterialDefinition } from '../materials/MaterialDefinition.js';

const registry = JSON.parse(readFileSync(path.join(assetsFixtureDir, 'registry.json'), 'utf8'));
const ROOT_FOLDER = 'Engine Content/Materials';
const FIXTURE_FOLDER = `${ROOT_FOLDER}/Test Fixtures`;
const STARTER_ID = /^mat_(batch1|batch2|render|starter)_|^mat_verify_wall$/;

const engineMaterials = registry.assets.filter((a) => a.kind === 'material' && a.folder?.startsWith(ROOT_FOLDER));
const starters = engineMaterials.filter((a) => a.folder === ROOT_FOLDER);
const fixtures = engineMaterials.filter((a) => a.folder === FIXTURE_FOLDER);

function load(entry) {
  return normalizeMaterialDefinition(JSON.parse(
    readFileSync(path.join(assetsFixtureDir, ...entry.path.split('/')), 'utf8'),
  ));
}

describe('Engine Content starter materials', () => {
  it('keeps only starters in the Engine Content Materials root', () => {
    const strays = starters.filter((a) => !STARTER_ID.test(a.id)).map((a) => a.id);
    expect(strays).toEqual([]);
  });

  it('keeps the texture / UV test fixtures in the Test Fixtures subfolder', () => {
    const ids = fixtures.map((a) => a.id).sort();
    expect(ids.filter((id) => id.startsWith('mat_batch8_'))).toHaveLength(9);
    expect(ids).not.toContain('mat_verify_wall');
    for (const entry of fixtures) {
      expect(entry.path).toBe(`${FIXTURE_FOLDER}/${entry.id}.json`);
    }
  });

  it('has a file and a preview on disk for every engine material', () => {
    for (const entry of engineMaterials) {
      expect(existsSync(path.join(assetsFixtureDir, ...entry.path.split('/'))), entry.path).toBe(true);
      expect(entry.meta?.previewPath, `${entry.id} previewPath`).toBeTruthy();
      expect(existsSync(path.join(assetsFixtureDir, ...entry.meta.previewPath.split('/'))), entry.id).toBe(true);
    }
  });

  it('covers every shading model', () => {
    const models = new Set(starters.map((a) => load(a).shadingModel));
    for (const model of ['standard', 'physical', 'basic', 'toon', 'matcap']) {
      expect(models.has(model), model).toBe(true);
    }
  });

  it('covers each physical feature with at least one starter', () => {
    const defs = starters.map(load);
    const has = (test) => defs.some(test);
    expect(has((d) => d.metalness === 1)).toBe(true);
    expect(has((d) => d.clearcoat > 0)).toBe(true);
    expect(has((d) => d.sheen > 0)).toBe(true);
    expect(has((d) => d.transmission > 0)).toBe(true);
    expect(has((d) => d.iridescence > 0)).toBe(true);
    expect(has((d) => d.anisotropy > 0)).toBe(true);
    expect(has((d) => d.dispersion > 0)).toBe(true);
    expect(has((d) => d.emissiveIntensity > 0)).toBe(true);
    expect(has((d) => d.roughness >= 0.85 && d.metalness === 0)).toBe(true);
  });

  it('only uses physical-only fields on physical starters', () => {
    for (const entry of starters.filter((a) => a.id.startsWith('mat_starter_'))) {
      const d = load(entry);
      if (d.shadingModel === 'physical') continue;
      expect(d.clearcoat + d.sheen + d.transmission + d.iridescence + Math.abs(d.anisotropy) + d.dispersion, entry.id).toBe(0);
    }
  });

  it('gives every new starter a unique, labelled name', () => {
    const named = starters.filter((a) => a.id.startsWith('mat_starter_'));
    expect(named.length).toBeGreaterThanOrEqual(20);
    expect(new Set(named.map((a) => a.name)).size).toBe(named.length);
    for (const a of named) expect(a.name.startsWith('Starter ')).toBe(true);
  });
});
