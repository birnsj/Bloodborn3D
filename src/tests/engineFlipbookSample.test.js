import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { assetsFixtureDir } from './helpers/fixturePaths.js';
import { normalizeParticleSystemDefinition } from '../particles/ParticleSystemDefinition.js';
import { spriteSheetOfTexture } from '../assets/spriteSheet.js';
import { particleListLabel, particleUsesFlipbook, toCatalogAsset } from '../assets/assetCatalog.js';
import { flipbookUsesSheetGrid } from '../particles/particleSpriteSheet.js';

const registry = JSON.parse(readFileSync(path.join(assetsFixtureDir, 'registry.json'), 'utf8'));

describe('Engine Content Floaty flipbook sample', () => {
  it('ships Floaty Flipbook under Engine Content/Particles and plays the Floaty 128 sheet', () => {
    const entry = registry.assets.find((a) => a.id === 'fx_sample_floaty_flipbook');
    expect(entry).toMatchObject({
      kind: 'particle',
      name: 'Floaty Flipbook',
      folder: 'Engine Content/Particles',
      path: 'Engine Content/Particles/fx_sample_floaty_flipbook.json',
    });
    expect(registry.folders).toContain('Engine Content/Particles');
    const full = path.join(assetsFixtureDir, ...entry.path.split('/'));
    expect(existsSync(full)).toBe(true);
    const def = normalizeParticleSystemDefinition(JSON.parse(readFileSync(full, 'utf8')));
    expect(def.emitters).toHaveLength(1);
    const em = def.emitters[0];
    expect(em.textureAssetId).toBe('tex_particle_rp_floaty_128');
    const sheet = spriteSheetOfTexture(registry.assets.find((a) => a.id === em.textureAssetId));
    expect(flipbookUsesSheetGrid(em.flipbook, sheet)).toBe(true);
    expect(em.flipbook).toMatchObject({ columns: 7, rows: 7, frameCount: 48, startFrame: 0, loop: true });
    expect(em.flipbook.fps).toBe(12);
    expect(em.maxParticles).toBe(1);
    expect(em.speedMin).toBe(0);
    expect(em.speedMax).toBe(0);
    expect(em.sizeAttenuation).toBe(true);
  });

  it('ships Star Flipbook under Engine Content/Particles and plays the 3-frame star sheet in place', () => {
    const entry = registry.assets.find((a) => a.id === 'fx_sample_star_flipbook');
    expect(entry).toMatchObject({
      kind: 'particle',
      name: 'Star Flipbook',
      folder: 'Engine Content/Particles',
      path: 'Engine Content/Particles/fx_sample_star_flipbook.json',
    });
    const full = path.join(assetsFixtureDir, ...entry.path.split('/'));
    expect(existsSync(full)).toBe(true);
    const def = normalizeParticleSystemDefinition(JSON.parse(readFileSync(full, 'utf8')));
    expect(def.emitters).toHaveLength(1);
    const em = def.emitters[0];
    expect(em.textureAssetId).toBe('tex_particle_rp_random_selection');
    const sheet = spriteSheetOfTexture(registry.assets.find((a) => a.id === em.textureAssetId));
    expect(flipbookUsesSheetGrid(em.flipbook, sheet)).toBe(true);
    expect(em.flipbook).toMatchObject({ columns: 3, rows: 1, frameCount: 3, startFrame: 0, loop: true });
    expect(em.flipbook.fps).toBe(1.5);
    expect(em.maxParticles).toBe(1);
    expect(em.speedMin).toBe(0);
    expect(em.speedMax).toBe(0);
    expect(em.sizeAttenuation).toBe(true);
  });

  it('ships one stationary Engine Content effect for each Unity Labs flipbook sheet', () => {
    const sheets = registry.assets.filter(
      (a) => a.kind === 'texture' && a.id.startsWith('tex_particle_unity_') && a.meta?.spriteSheet,
    );
    expect(sheets).toHaveLength(28);
    for (const sheetEntry of sheets) {
      const id = `fx_sample_unity_${sheetEntry.id.replace(/^tex_particle_unity_/, '')}`;
      const entry = registry.assets.find((a) => a.id === id);
      expect(entry, id).toMatchObject({
        kind: 'particle',
        folder: 'Engine Content/Particles',
        path: `Engine Content/Particles/${id}.json`,
      });
      expect(entry.tags).toContain('flipbook');
      expect(entry.meta?.flipbook).toBe(true);
      const full = path.join(assetsFixtureDir, ...entry.path.split('/'));
      expect(existsSync(full), entry.path).toBe(true);
      const def = normalizeParticleSystemDefinition(JSON.parse(readFileSync(full, 'utf8')));
      expect(def.emitters).toHaveLength(1);
      const em = def.emitters[0];
      expect(em.textureAssetId).toBe(sheetEntry.id);
      const sheet = spriteSheetOfTexture(sheetEntry);
      expect(flipbookUsesSheetGrid(em.flipbook, sheet)).toBe(true);
      expect(em.maxParticles).toBe(1);
      expect(em.speedMin).toBe(0);
      expect(em.speedMax).toBe(0);
      expect(em.sizeAttenuation).toBe(true);
      expect(em.flipbook.fps).toBe(12);
      if (def.category === 'Combat') expect(em.flipbook.loop).toBe(false);
      else expect(em.flipbook.loop).toBe(true);
    }
  });

  it('marks flipbook particles in the Visual FX list and Asset Viewer type line', () => {
    const floaty = registry.assets.find((a) => a.id === 'fx_sample_floaty_flipbook');
    const explosion = registry.assets.find((a) => a.id === 'fx_sample_unity_explosion_00');
    const spray = registry.assets.find((a) => a.id === 'fx_sample_candle_flame');
    expect(particleUsesFlipbook(floaty, registry)).toBe(true);
    expect(particleListLabel(floaty, registry)).toBe('Floaty Flipbook');
    expect(particleListLabel(explosion, registry)).toBe('Explosion 00 · Flipbook');
    expect(particleUsesFlipbook(spray, registry)).toBe(false);
    expect(particleListLabel(spray, registry)).toBe(spray.name);
    const catalog = toCatalogAsset(explosion, null, { registry });
    expect(catalog.meta.flipbook).toBe(true);
    expect(catalog.preview.note).toMatch(/^Flipbook/);
  });
});
