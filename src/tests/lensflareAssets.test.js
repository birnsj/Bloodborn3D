import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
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
  normalizeLensflareSpread,
  LENSFLARE_DEFAULT_FALLOFF,
  LENSFLARE_DEFAULT_OPACITY,
  LENSFLARE_DEFAULT_SPREAD,
} from '../components/LightComponent.js';
import { lensflareBakePartial } from '../editor/lensflare/applyLensflareAsset.js';
import { getHelpEntry } from '../ui/hoverHelp/helpContent.js';
import { getEncyclopediaTerm } from '../ui/hoverHelp/encyclopedia.js';
import {
  LENSFLARE_TEXTURE_RECIPES,
  LENSFLARE_TEXTURE_SIZE,
  getLensflareTextureRecipe,
  recipeBorderMax,
  sampleMain,
  lensflareSmoothRadius,
  sampleRecipeToField,
  blurLensflareField,
  bakeLensflareLuminanceField,
  encodeLensflareRgba,
  recipeIdFromTextureAssetId,
} from '../lensflare/lensflareTextureRecipes.js';

const read = (rel) => readFileSync(path.resolve(import.meta.dirname, '..', rel), 'utf8');

describe('lensflare assets', () => {
  it('registers kind, folder, and dock editor (not a workspace)', () => {
    expect(ASSET_KINDS.lensflare).toBe('lensflare');
    expect(folderForKind(ASSET_KINDS.lensflare)).toBe('Engine Content/Lensflares');
    expect(ASSET_FOLDERS).toContain('Engine Content/Lensflares');
    expect(WORKSPACES.some((w) => w.id === 'lensflare')).toBe(false);
    expect(read('editor/layout/layoutPrefs.js')).toContain('lensflareEditorVisible');
    expect(read('editor/layout/WorkspaceNav.jsx')).toContain('useOpenLensflareEditor');
    expect(read('editor/layout/AssetViewer.jsx')).toContain('openLensflareEditor(asset.id)');
  });

  it('normalizes definitions and seeds soft elements by default', () => {
    const def = createLensflareDefinition({ name: 'Test Flare' });
    expect(def.type).toBe('lensflare');
    expect(def.elements.length).toBeGreaterThan(0);
    expect(def.elements[0].textureAssetId).toBeTruthy();
    const meta = lensflareRegistryMeta(def);
    expect(meta.elementCount).toBe(def.elements.length);
    expect(meta.previewTextureAssetId).toBeTruthy();
    expect(meta.previewPath).toMatch(/^textures\//);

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
    expect(n.lensflareSpread).toBe(LENSFLARE_DEFAULT_SPREAD);
  });

  it('normalizes stack spread and bakes it onto lights', () => {
    expect(normalizeLensflareSpread(undefined)).toBe(1);
    expect(normalizeLensflareSpread(2.5)).toBeCloseTo(2.5);
    expect(normalizeLensflareSpread(9)).toBe(3);
    expect(normalizeLensflareSpread(-1)).toBe(0);

    const def = createLensflareDefinition({ name: 'Wide', spread: 1.5, preset: 'soft' });
    expect(def.spread).toBeCloseTo(1.5);
    const baked = lensflareBakePartial(def);
    expect(baked.lensflareSpread).toBeCloseTo(1.5);

    const dirty = normalizeLensflareDefinition({ ...def, spread: 1 });
    expect(isLensflareDraftDirty(def, dirty)).toBe(true);
  });

  it('has workspace help, control tips, and encyclopedia entries', () => {
    expect(getHelpEntry('workspace.lensflare')?.title).toBe('Light Works');
    expect(getHelpEntry('lensflare.element.smooth')?.title).toBe('Smooth');
    expect(getHelpEntry('lensflare.identity.spread')?.title).toBe('Spread');
    expect(getHelpEntry('lensflare.apply')?.title).toMatch(/Apply/);
    expect(getHelpEntry('details.light.lensflareSpread')?.title).toMatch(/spread/i);
    expect(getHelpEntry('details.light.lensflarePreset')?.title).toMatch(/preset/i);
    expect(getHelpEntry('viewport.showLensflare')?.title).toMatch(/Lensflare/);
    expect(getEncyclopediaTerm('lensflare-asset')?.category).toBe('Assets');
    expect(getEncyclopediaTerm('lensflare-spread')?.category).toBe('Lighting');
    expect(getEncyclopediaTerm('flare-viewport')?.term).toMatch(/Flare/);
    expect(getEncyclopediaTerm('lensflare-asset')?.seeAlso).toContain('lensflare-spread');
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
    expect(recipeIdFromTextureAssetId('tex_flare_star8')).toBe('star8');
    expect(recipeIdFromTextureAssetId('flare_streak_123')).toBe('streak');
    expect(recipeIdFromTextureAssetId('other')).toBeNull();

    for (const recipe of LENSFLARE_TEXTURE_RECIPES) {
      expect(recipeBorderMax(recipe.sample, LENSFLARE_TEXTURE_SIZE)).toBeLessThan(0.02);
    }

    const mid = Math.floor((LENSFLARE_TEXTURE_SIZE - 1) / 2);
    expect(sampleMain(mid, mid, LENSFLARE_TEXTURE_SIZE)).toBeGreaterThan(0.5);
  });

  it('maps Generate Smooth scrub to blur radius and softens baked fields', () => {
    expect(lensflareSmoothRadius(0, 512)).toBe(0);
    expect(lensflareSmoothRadius(1, 512)).toBe(61);
    expect(lensflareSmoothRadius(0.35, 512)).toBeGreaterThan(0);

    const size = 64;
    const sharp = new Float32Array(size * size);
    const mid = Math.floor((size - 1) / 2);
    sharp[mid * size + mid] = 1;
    const soft = blurLensflareField(sharp, size, 3);
    expect(soft[mid * size + mid]).toBeLessThan(1);
    expect(soft[mid * size + mid + 1]).toBeGreaterThan(0);
    expect(soft[0]).toBe(0);

    const field = bakeLensflareLuminanceField(sampleMain, size, 0.5);
    expect(field[mid * size + mid]).toBeGreaterThan(0.3);
    const border = sampleRecipeToField(sampleMain, size);
    const blurred = blurLensflareField(border, size, lensflareSmoothRadius(1, size));
    let borderMax = 0;
    for (let i = 0; i < size; i++) {
      borderMax = Math.max(
        borderMax,
        blurred[i],
        blurred[(size - 1) * size + i],
        blurred[i * size],
        blurred[i * size + (size - 1)],
      );
    }
    expect(borderMax).toBeLessThan(0.05);
  });

  it('encodes white RGB with luminance alpha for additive Lensflare blending', () => {
    const field = new Float32Array([0, 0.5, 1]);
    const rgba = encodeLensflareRgba(field);
    expect(Array.from(rgba)).toEqual([
      255, 255, 255, 0,
      255, 255, 255, 128,
      255, 255, 255, 255,
    ]);
  });
});

/**
 * Source-bloom presets: the flare grows toward the light. Element sizes are fixed screen
 * pixels in three.js, so the only way to make the source read as the biggest part of the
 * flare is to author the distance-0 element largest and shrink sizes as distance grows.
 */
describe('lensflare library source-bloom presets', () => {
  const PRESET_IDS = ['flare_sunburst', 'flare_anamorphic', 'flare_starburst', 'flare_orb_chain'];
  const root = path.resolve(import.meta.dirname, '../..');
  const registry = JSON.parse(readFileSync(path.join(root, 'public/assets/registry.json'), 'utf8'));
  const registryIds = new Set(registry.assets.map((a) => a.id));

  for (const id of PRESET_IDS) {
    it(`${id}: source element is largest and sizes shrink with distance`, () => {
      const raw = JSON.parse(readFileSync(path.join(root, 'public/assets/Engine Content/Lensflares', `${id}.json`), 'utf8'));
      const def = normalizeLensflareDefinition(raw);
      const active = activeLensflareElements(def.elements);
      const source = active.filter((el) => el.distance === 0);
      expect(source.length).toBeGreaterThan(0);
      const largest = Math.max(...active.map((el) => el.size));
      expect(Math.max(...source.map((el) => el.size))).toBe(largest);

      // Pairwise, so elements sharing a distance (e.g. two at 0) may list in any order.
      for (const a of active) {
        for (const b of active) {
          if (a.distance < b.distance) expect(a.size).toBeGreaterThanOrEqual(b.size);
        }
      }
    });

    it(`${id}: registered as a Lensflares/ asset whose textures exist`, () => {
      const entry = registry.assets.find((a) => a.id === id);
      expect(entry?.kind).toBe('lensflare');
      expect(entry?.folder).toBe('Engine Content/Lensflares');
      const raw = JSON.parse(readFileSync(path.join(root, 'public/assets/Engine Content/Lensflares', `${id}.json`), 'utf8'));
      expect(entry.meta.elementCount).toBe(raw.elements.length);
      for (const el of raw.elements) {
        expect(registryIds.has(el.textureAssetId)).toBe(true);
      }
    });
  }
});
