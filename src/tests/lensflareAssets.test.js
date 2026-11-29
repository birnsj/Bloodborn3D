import { describe, expect, it } from 'vitest';
import {
  createLensflareDefinition,
  normalizeLensflareDefinition,
  lensflareDefinitionForDuplicate,
  isLensflareDraftDirty,
  lensflareRegistryMeta,
} from '../lensflare/LensflareDefinition.js';
import { ASSET_KINDS, folderForKind } from '../assets/AssetRegistry.js';
import { ASSET_FOLDERS } from '../data/sampleAssets.js';
import { WORKSPACES } from '../editor/layout/layoutPrefs.js';
import {
  normalizeLightFields,
  normalizeLensflareElements,
  activeLensflareElements,
  lensflareDistanceDim,
  lensflareElementBrightness,
  LENSFLARE_DEFAULT_FALLOFF,
  LENSFLARE_DEFAULT_OPACITY,
} from '../components/LightComponent.js';
import { getHelpEntry } from '../ui/hoverHelp/helpContent.js';
import { getEncyclopediaTerm } from '../ui/hoverHelp/encyclopedia.js';
import {
  LENSFLARE_TEXTURE_RECIPES,
  LENSFLARE_TEXTURE_SIZE,
  getLensflareTextureRecipe,
  recipeBorderMax,
  sampleMain,
} from '../lensflare/lensflareTextureRecipes.js';

describe('lensflare assets', () => {
  it('registers kind, folder, and workspace', () => {
    expect(ASSET_KINDS.lensflare).toBe('lensflare');
    expect(folderForKind(ASSET_KINDS.lensflare)).toBe('Lensflares');
    expect(ASSET_FOLDERS).toContain('Lensflares');
    expect(WORKSPACES.some((w) => w.id === 'lensflare')).toBe(true);
  });

  it('normalizes definitions and seeds soft elements by default', () => {
    const def = createLensflareDefinition({ name: 'Test Flare' });
    expect(def.type).toBe('lensflare');
    expect(def.elements.length).toBeGreaterThan(0);
    expect(def.elements[0].textureAssetId).toBeTruthy();
    expect(lensflareRegistryMeta(def).elementCount).toBe(def.elements.length);

    const dup = lensflareDefinitionForDuplicate(def);
    expect(dup.name).toContain('Copy');
    expect(dup.elements.length).toBe(def.elements.length);
  });

  it('tracks draft dirtiness by name/elements', () => {
    const a = normalizeLensflareDefinition({ id: 'flare_x', name: 'A', elements: [] });
    const b = normalizeLensflareDefinition({ ...a, name: 'B' });
    expect(isLensflareDraftDirty(a, a)).toBe(false);
    expect(isLensflareDraftDirty(a, b)).toBe(true);
  });

  it('keeps disabled elements in data but drops them from the active stack', () => {
    const list = normalizeLensflareElements([
      { textureAssetId: 'tex_flare_main', color: '#fff', size: 100, distance: 0 },
      { textureAssetId: 'tex_flare_hex', color: '#88aaff', size: 60, distance: 0.4, enabled: false },
      { textureAssetId: 'tex_flare_ring', color: '#ffcc88', size: 90, distance: 0.7, enabled: true },
    ]);
    expect(list).toHaveLength(3);
    expect(list[0].enabled).toBe(true);
    expect(list[1].enabled).toBe(false);
    expect(activeLensflareElements(list).map((el) => el.textureAssetId)).toEqual([
      'tex_flare_main',
      'tex_flare_ring',
    ]);

    const dirty = normalizeLensflareDefinition({
      id: 'flare_x',
      name: 'A',
      elements: list,
    });
    const toggled = normalizeLensflareDefinition({
      ...dirty,
      elements: list.map((el, i) => (i === 1 ? { ...el, enabled: true } : el)),
    });
    expect(isLensflareDraftDirty(dirty, toggled)).toBe(true);
  });

  it('serializes lensflareAssetId on lights', () => {
    const n = normalizeLightFields({
      lightType: 'point',
      lensflareEnabled: true,
      lensflareAssetId: 'flare_red_hot',
      lensflareElements: [
        { textureAssetId: 'tex_flare_main', color: '#fff', size: 100, distance: 0 },
      ],
    });
    expect(n.lensflareAssetId).toBe('flare_red_hot');
    expect(n.lensflareEnabled).toBe(true);
  });

  it('has workspace help and encyclopedia entry', () => {
    expect(getHelpEntry('workspace.lensflare')?.title).toBe('Lensflare');
    expect(getEncyclopediaTerm('lensflare-asset')?.category).toBe('Assets');
  });

  it('dims secondary flares by axis distance and per-element opacity/falloff', () => {
    expect(lensflareDistanceDim(0)).toBe(1);
    expect(lensflareDistanceDim(1)).toBeCloseTo(0.3);
    expect(lensflareDistanceDim(0.4)).toBeCloseTo(0.72);
    expect(lensflareDistanceDim(0.7)).toBeLessThan(lensflareDistanceDim(0.4));
    expect(lensflareDistanceDim(1, 0)).toBe(1);
    expect(lensflareDistanceDim(1, 1)).toBe(0);

    const n = normalizeLensflareElements([
      { textureAssetId: 'tex_flare_main', color: '#fff', size: 100, distance: 0.5 },
      { textureAssetId: 'tex_flare_hex', color: '#fff', size: 60, distance: 0.5, opacity: 0.5, falloff: 0 },
    ]);
    expect(n[0].opacity).toBe(LENSFLARE_DEFAULT_OPACITY);
    expect(n[0].falloff).toBe(LENSFLARE_DEFAULT_FALLOFF);
    expect(n[1].opacity).toBe(0.5);
    expect(n[1].falloff).toBe(0);
    expect(lensflareElementBrightness(n[0])).toBeCloseTo(1 - 0.5 * 0.7);
    expect(lensflareElementBrightness(n[1])).toBeCloseTo(0.5);
  });

  it('exposes procedural texture recipes with safe black borders', () => {
    const ids = LENSFLARE_TEXTURE_RECIPES.map((r) => r.id);
    expect(ids).toEqual([
      'main', 'hex', 'ring', 'streak', 'iris', 'cross', 'ghost', 'halo',
      'star4', 'star6', 'star8', 'twinkle', 'nova', 'spark', 'burst',
    ]);
    expect(getLensflareTextureRecipe('streak')?.name).toBe('Anamorphic Streak');
    expect(getLensflareTextureRecipe('star8')?.name).toBe('8-Point Starburst');
    expect(getLensflareTextureRecipe('twinkle')?.name).toBe('Twinkle Star');
    expect(getLensflareTextureRecipe('nova')?.name).toBe('Nova Star');
    expect(getLensflareTextureRecipe('spark')?.name).toBe('Sci-Fi Spark');
    expect(getLensflareTextureRecipe('burst')?.name).toBe('Sci-Fi Burst');
    expect(getLensflareTextureRecipe('nope')).toBeNull();

    for (const recipe of LENSFLARE_TEXTURE_RECIPES) {
      expect(recipeBorderMax(recipe.sample, LENSFLARE_TEXTURE_SIZE)).toBeLessThan(0.02);
    }

    const mid = Math.floor((LENSFLARE_TEXTURE_SIZE - 1) / 2);
    expect(sampleMain(mid, mid, LENSFLARE_TEXTURE_SIZE)).toBeGreaterThan(0.5);
  });
});
