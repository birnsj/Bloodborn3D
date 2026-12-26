import { describe, expect, it } from 'vitest';
import {
  DEFAULT_SKYBOX_CLOUD_SCROLL_SPEED,
  createSkyboxDefinition,
  isSkyboxDraftDirty,
  normalizeSkyboxDefinition,
  skyboxDefinitionForDuplicate,
  skyboxFromRegistryEntry,
  skyboxRegistryMeta,
} from '../skybox/SkyboxDefinition.js';

describe('Skybox cloud fields', () => {
  it('defaults to no clouds, full opacity, and a slow drift', () => {
    const def = normalizeSkyboxDefinition({ id: 'sky_a' });
    expect(def.cloudTextureAssetId).toBeNull();
    expect(def.cloudOpacity).toBe(1);
    expect(def.cloudScrollSpeed).toBe(DEFAULT_SKYBOX_CLOUD_SCROLL_SPEED);
    expect(def.schemaVersion).toBe(1);
  });

  it('clamps opacity and scroll speed', () => {
    expect(normalizeSkyboxDefinition({ cloudOpacity: 2 }).cloudOpacity).toBe(1);
    expect(normalizeSkyboxDefinition({ cloudOpacity: -1 }).cloudOpacity).toBe(0);
    expect(normalizeSkyboxDefinition({ cloudScrollSpeed: 4 }).cloudScrollSpeed).toBe(1);
    expect(normalizeSkyboxDefinition({ cloudScrollSpeed: -1 }).cloudScrollSpeed).toBe(0);
    expect(normalizeSkyboxDefinition({ cloudTextureAssetId: '' }).cloudTextureAssetId).toBeNull();
  });

  it('carries cloud fields through meta, duplicate, and dirty checks', () => {
    const def = createSkyboxDefinition({
      id: 'sky_c',
      name: 'Clouds',
      cloudTextureAssetId: 'tex_sky_clouds',
      cloudOpacity: 0.6,
      cloudScrollSpeed: 0.1,
    });
    const meta = skyboxRegistryMeta(def);
    expect(meta.cloudTextureAssetId).toBe('tex_sky_clouds');
    expect(meta.cloudOpacity).toBe(0.6);
    expect(meta.cloudScrollSpeed).toBe(0.1);
    const back = skyboxFromRegistryEntry({ id: 'sky_c', name: 'Clouds', meta });
    expect(back.cloudTextureAssetId).toBe('tex_sky_clouds');
    expect(skyboxDefinitionForDuplicate(def).cloudTextureAssetId).toBe('tex_sky_clouds');
    expect(isSkyboxDraftDirty(def, { ...def, cloudOpacity: 0.2 })).toBe(true);
    expect(isSkyboxDraftDirty(def, { ...def })).toBe(false);
  });
});
