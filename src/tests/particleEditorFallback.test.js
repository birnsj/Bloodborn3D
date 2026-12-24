import { beforeEach, describe, expect, it } from 'vitest';
import {
  markParticleEditorAssetMissing,
  pickDefaultParticleAssetId,
  pickEngineParticleAssetId,
  resetParticleEditorMissingIds,
  resolveParticleEditorAssetId,
} from '../editor/particles/particleEditorOpen.js';

const registry = {
  assets: [
    {
      id: 'fx_project_flame',
      kind: 'particle',
      name: 'Warm Flame',
      folder: 'Project Content/Particles',
      path: 'Project Content/Particles/fx_project_flame.json',
    },
    {
      id: 'fx_engine_star',
      kind: 'particle',
      name: 'Star Flipbook',
      folder: 'Engine Content/Particles',
      path: 'Engine Content/Particles/fx_engine_star.json',
    },
    {
      id: 'fx_engine_floaty',
      kind: 'particle',
      name: 'Floaty Flipbook',
      folder: 'Engine Content/Particles',
      path: 'Engine Content/Particles/fx_engine_floaty.json',
    },
  ],
};

describe('Visual FX particle fallback', () => {
  beforeEach(() => {
    resetParticleEditorMissingIds();
  });

  it('keeps a remembered particle that still exists', () => {
    expect(resolveParticleEditorAssetId(registry, ['fx_project_flame', 'fx_engine_star']))
      .toBe('fx_project_flame');
  });

  it('falls back to the first engine particle when the remembered id is missing', () => {
    expect(pickEngineParticleAssetId(registry)).toBe('fx_engine_floaty');
    expect(resolveParticleEditorAssetId(registry, ['fx_missing_does_not_exist']))
      .toBe('fx_engine_floaty');
    expect(pickDefaultParticleAssetId(registry)).toBe('fx_engine_floaty');
  });

  it('uses a project particle only when Engine Content has none', () => {
    const projectOnly = { assets: [registry.assets[0]] };
    expect(resolveParticleEditorAssetId(projectOnly, ['fx_gone'])).toBe('fx_project_flame');
  });

  it('waits for the library before replacing an unchecked remembered id', () => {
    expect(resolveParticleEditorAssetId({ assets: [] }, ['fx_missing_does_not_exist']))
      .toBe('fx_missing_does_not_exist');
  });

  it('falls back to an engine particle after a listed particle fails to load', () => {
    markParticleEditorAssetMissing('fx_project_flame');
    expect(resolveParticleEditorAssetId(registry, ['fx_project_flame'])).toBe('fx_engine_floaty');
  });
});
