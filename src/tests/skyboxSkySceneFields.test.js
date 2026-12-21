import { describe, expect, it } from 'vitest';
import {
  createSkyboxDefinition,
  filterSkySceneLevelInput,
  isSkyboxDraftDirty,
  normalizeSkySceneLevel,
  normalizeSkyboxDefinition,
  ownedSkySceneLevel,
  skyboxDefinitionForDuplicate,
  skyboxFromRegistryEntry,
  skyboxRegistryMeta,
} from '../skybox/SkyboxDefinition.js';

describe('Skybox sky scene fields (Part D data)', () => {
  it('defaults to no sky scene and infinite-distance parallax', () => {
    const def = normalizeSkyboxDefinition({ id: 'sky_a' });
    expect(def.skySceneLevel).toBeNull();
    expect(def.parallaxScale).toBe(0);
  });

  it('accepts only safe level file base names', () => {
    expect(normalizeSkySceneLevel('city-skyline_2')).toBe('city-skyline_2');
    expect(normalizeSkySceneLevel('  padded  ')).toBe('padded');
    expect(normalizeSkySceneLevel('../etc/passwd')).toBeNull();
    expect(normalizeSkySceneLevel('name.json')).toBeNull();
    expect(normalizeSkySceneLevel('')).toBeNull();
    expect(normalizeSkySceneLevel(null)).toBeNull();
    expect(normalizeSkySceneLevel({})).toBeNull();
    expect(normalizeSkySceneLevel(42)).toBe('42');
  });

  it('clamps parallax to 0..1 and ignores non-numbers', () => {
    expect(normalizeSkyboxDefinition({ parallaxScale: 3 }).parallaxScale).toBe(1);
    expect(normalizeSkyboxDefinition({ parallaxScale: -1 }).parallaxScale).toBe(0);
    expect(normalizeSkyboxDefinition({ parallaxScale: 'far' }).parallaxScale).toBe(0);
    expect(normalizeSkyboxDefinition({ parallaxScale: 0.25 }).parallaxScale).toBe(0.25);
  });

  it('carries both fields through the registry meta and back', () => {
    const def = createSkyboxDefinition({ id: 'sky_b', skySceneLevel: 'city-skyline', parallaxScale: 0.4 });
    const meta = skyboxRegistryMeta(def);
    expect(meta.skySceneLevel).toBe('city-skyline');
    expect(meta.parallaxScale).toBe(0.4);
    const back = skyboxFromRegistryEntry({ id: 'sky_b', name: 'B', meta });
    expect(back.skySceneLevel).toBe('city-skyline');
    expect(back.parallaxScale).toBe(0.4);
  });

  it('does not share the source sky scene on duplicate', () => {
    const copy = skyboxDefinitionForDuplicate({ id: 'sky_c', name: 'C', skySceneLevel: 'city', parallaxScale: 0.5 });
    expect(copy.skySceneLevel).toBeNull();
    expect(copy.parallaxScale).toBe(0.5);
    expect(ownedSkySceneLevel('sky_c')).toBe('sky_c-scene');
  });

  it('marks the draft dirty when either field changes', () => {
    const base = createSkyboxDefinition({ id: 'sky_d', name: 'D' });
    expect(isSkyboxDraftDirty(base, { ...base, skySceneLevel: 'city' })).toBe(true);
    expect(isSkyboxDraftDirty(base, { ...base, parallaxScale: 0.5 })).toBe(true);
    expect(isSkyboxDraftDirty(base, { ...base })).toBe(false);
  });

  it('uses the Skybox lighting for the sky scene only when the flag is exactly true', () => {
    expect(normalizeSkyboxDefinition({ id: 'sky_e' }).skySceneUseLighting).toBe(false);
    expect(normalizeSkyboxDefinition({ id: 'sky_e', skySceneUseLighting: 'yes' }).skySceneUseLighting).toBe(false);
    expect(normalizeSkyboxDefinition({ id: 'sky_e', skySceneUseLighting: true }).skySceneUseLighting).toBe(true);
  });

  it('carries the lighting flag through meta, duplicate and dirty checks', () => {
    const def = createSkyboxDefinition({ id: 'sky_f', name: 'F', skySceneUseLighting: true });
    const back = skyboxFromRegistryEntry({ id: 'sky_f', name: 'F', meta: skyboxRegistryMeta(def) });
    expect(back.skySceneUseLighting).toBe(true);
    expect(skyboxDefinitionForDuplicate(def).skySceneUseLighting).toBe(true);
    expect(isSkyboxDraftDirty(def, { ...def, skySceneUseLighting: false })).toBe(true);
  });
});

describe('Sky scene level text field (Part D editor)', () => {
  it('drops characters that are not letters, digits, - or _ as they are typed', () => {
    expect(filterSkySceneLevelInput('city skyline!')).toBe('cityskyline');
    expect(filterSkySceneLevelInput('../etc')).toBe('etc');
    expect(filterSkySceneLevelInput('city-2_b')).toBe('city-2_b');
  });

  it('returns null for an empty field', () => {
    expect(filterSkySceneLevelInput('')).toBeNull();
    expect(filterSkySceneLevelInput('   ')).toBeNull();
    expect(filterSkySceneLevelInput(null)).toBeNull();
  });
});