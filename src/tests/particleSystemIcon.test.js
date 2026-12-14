import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { assetsFixtureDir } from './helpers/fixturePaths.js';
import { toCatalogAsset } from '../assets/assetCatalog.js';

const ICON_ID = 'tex_icon_particle';
const ICON_PATH = 'Engine Content/Textures/tex_icon_particle.png';

describe('particle system global icon', () => {
  const registry = JSON.parse(readFileSync(path.join(assetsFixtureDir, 'registry.json'), 'utf8'));

  it('ships tex_icon_particle in Engine Content Textures', () => {
    const entry = registry.assets.find((a) => a.id === ICON_ID && a.kind === 'texture');
    expect(entry).toBeTruthy();
    expect(entry.folder).toBe('Engine Content/Textures');
    expect(entry.path).toBe(ICON_PATH);
    expect(entry.meta?.role).toBe('particleSystemIcon');
    expect(existsSync(path.join(assetsFixtureDir, ...ICON_PATH.split('/')))).toBe(true);
  });

  it('uses an icon tile for Content Browser particle assets (same pattern as skybox/level)', () => {
    const sample = registry.assets.find((a) => a.kind === 'particle');
    expect(sample).toBeTruthy();
    const catalog = toCatalogAsset(sample);
    expect(catalog.preview.kind).toBe('icon');
    expect(catalog.preview.icon).toBe('particle');
    expect(catalog.preview.url).toBeUndefined();
  });

  it('wires AssetThumbnail to IconParticles like other icon kinds', () => {
    const src = readFileSync(path.join(process.cwd(), 'src/editor/assets/AssetThumbnail.jsx'), 'utf8');
    expect(src).toContain('IconParticles');
    expect(src).toContain("type === 'particle'");
    expect(src).toContain('bb-asset-thumb--');
  });
});
