import { describe, expect, it, vi } from 'vitest';
import {
  GRID_SPACINGS,
  MODULAR_GRID_SIGNATURE_KEY,
  TEXEL_DENSITIES,
  gridMaterialDefinition,
  gridMaterialId,
  gridSignature,
  gridTextureLayout,
  normalizeGridSettings,
} from '../materials/modularGridSpec.js';
import { drawGridTexture } from '../editor/modularPieces/gridTextureCanvas.js';
import { ensureGridAssets, planGridAssets } from '../editor/modularPieces/gridAssets.js';

describe('modular grid layout', () => {
  it('keeps spacing and texel density independent and physically exact', () => {
    for (const spacingEu of GRID_SPACINGS) {
      for (const texelsPerMeter of TEXEL_DENSITIES) {
        const layout = gridTextureLayout({ spacingEu, texelsPerMeter });
        expect(layout.periodEu % spacingEu).toBe(0);
        // uvScale repeats the texture every periodEu over UVs measured in meters.
        expect(layout.uvScale * (layout.periodEu / 100)).toBeCloseTo(1, 10);
        expect(layout.sizePx / (layout.periodEu / 100)).toBeCloseTo(texelsPerMeter, -1);
        expect(layout.densityErrorPercent).toBeLessThan(0.2);
      }
    }
    expect(gridTextureLayout({ style: 'solid' })).toBeNull();
  });

  it('gives identical settings one signature and different settings another', () => {
    const base = { style: 'measurement', spacingEu: 32, texelsPerMeter: 512 };
    expect(gridSignature(base)).toBe(gridSignature({ ...base, colors: { background: '#D6D9DE' } }));
    for (const patch of [
      { style: 'labeled' },
      { spacingEu: 64 },
      { texelsPerMeter: 256 },
      { colors: { line: '#000000' } },
    ]) {
      expect(gridSignature({ ...base, ...patch })).not.toBe(gridSignature(base));
    }
    // Line weights only apply to Custom Grid.
    expect(gridSignature({ ...base, lineWidthEu: 8 })).toBe(gridSignature(base));
    expect(gridSignature({ ...base, style: 'custom', lineWidthEu: 8 }))
      .not.toBe(gridSignature({ ...base, style: 'custom' }));
    expect(gridSignature({ style: 'solid', spacingEu: 8 })).toBe('solid');
    expect(normalizeGridSettings({ spacingEu: 33 }).spacingEu).toBe(32);
  });

  it('describes a matte shared material with a physical repeat', () => {
    const definition = gridMaterialDefinition({ spacingEu: 256 }, { textureId: 'tex_a' });
    expect(definition).toMatchObject({
      id: gridMaterialId({ spacingEu: 256 }),
      baseColorMapId: 'tex_a',
      uvScale: { x: 100 / 256, y: 100 / 256 },
      envMapIntensity: 0,
    });
    expect(gridMaterialDefinition({ style: 'solid' }).uvScale).toEqual({ x: 1, y: 1 });
  });
});

describe('modular grid drawing', () => {
  function record(settings) {
    const rects = [];
    const texts = [];
    const ctx = {
      fillRect: (...args) => rects.push(args),
      fillText: (text) => texts.push(text),
      save() {},
      restore() {},
    };
    const drawn = drawGridTexture(ctx, settings);
    return { drawn, rects, texts };
  }

  it('draws cell lines at the chosen spacing and seamless tile edges', () => {
    const { rects } = record({ spacingEu: 32, texelsPerMeter: 512 });
    const { sizePx, cellPx } = gridTextureLayout({ spacingEu: 32, texelsPerMeter: 512 });
    const vertical = rects.slice(1).filter(([, y, , h]) => y === 0 && h === sizePx);
    const centers = vertical.map(([x, , w]) => x + w / 2);
    for (let i = 1; i < 4; i += 1) {
      expect(centers.some((center) => Math.abs(center - i * cellPx) <= 1)).toBe(true);
    }
    const left = vertical.find(([x]) => x === 0);
    const right = vertical.find(([x, , w]) => x + w === sizePx);
    expect(left[2]).toBe(right[2]);
  });

  it('labels with the physical cell size and the density', () => {
    expect(record({ style: 'labeled', spacingEu: 64 }).texts).toContain('64 eu');
    expect(record({ style: 'labeled', spacingEu: 8, texelsPerMeter: 128 }).texts)
      .toEqual(['8 eu grid']);
    expect(record({ style: 'density', texelsPerMeter: 1024 }).texts).toContain('1024 px/m');
    expect(record({ style: 'density', texelsPerMeter: 2048 }).texts).toContain('2048 px/m');
    expect(normalizeGridSettings({ texelsPerMeter: 2048 }).texelsPerMeter).toBe(2048);
    expect(record({ style: 'measurement' }).texts).toEqual([]);
    expect(record({ style: 'solid' }).drawn).toBe(false);
  });
});

describe('modular grid asset reuse', () => {
  function fakeApi() {
    const registry = { assets: [] };
    let next = 0;
    const api = {
      importTexture: vi.fn(async (file, { name, folder }) => {
        const asset = { id: `tex_${next += 1}`, kind: 'texture', name, folder, meta: {} };
        registry.assets.push(asset);
        return { asset, registry };
      }),
      patchTextureMeta: vi.fn(async (id, meta) => {
        Object.assign(registry.assets.find((a) => a.id === id).meta, meta);
        return { registry };
      }),
      createMaterial: vi.fn(async ({ id, name, folder }) => {
        registry.assets.push({ id, kind: 'material', name, folder });
        return { registry };
      }),
      updateMaterial: vi.fn(async () => ({ registry })),
    };
    return { registry, api };
  }

  const run = (state, scope, settings = {}) => ensureGridAssets({
    settings,
    registry: state.registry,
    scope,
    textureFolder: `${scope === 'engine' ? 'Engine' : 'Project'} Content/Modular Pieces/Textures`,
    materialFolder: `${scope === 'engine' ? 'Engine' : 'Project'} Content/Modular Pieces/Materials`,
    api: state.api,
    renderTexture: async () => ({ name: 'grid.png' }),
  });

  it('writes one texture and material, then reuses them', async () => {
    const state = fakeApi();
    const first = await run(state, 'engine');
    const second = await run(state, 'engine');
    expect(first).toMatchObject({ createdTexture: true, createdMaterial: true });
    expect(second).toMatchObject({
      createdTexture: false,
      createdMaterial: false,
      textureId: first.textureId,
      materialId: first.materialId,
    });
    expect(state.api.importTexture).toHaveBeenCalledTimes(1);
    expect(state.registry.assets[0].meta[MODULAR_GRID_SIGNATURE_KEY]).toBe(gridSignature({}));
  });

  it('never lets an engine export reuse project assets', async () => {
    const state = fakeApi();
    const project = await run(state, 'project');
    const engine = await run(state, 'engine');
    expect(engine.createdTexture).toBe(true);
    expect(engine.createdMaterial).toBe(true);
    expect(engine.textureId).not.toBe(project.textureId);
    expect(engine.materialId).toBe(`${project.materialId}_engine`);
    // Project content may use what Engine Content provides.
    expect(planGridAssets({ settings: {}, registry: state.registry, scope: 'project' }).texture)
      .toBeTruthy();
  });

  it('repoints a material whose texture was deleted', async () => {
    const state = fakeApi();
    const first = await run(state, 'engine');
    state.registry.assets.splice(state.registry.assets.findIndex((a) => a.id === first.textureId), 1);
    const again = await run(state, 'engine');
    expect(again.createdTexture).toBe(true);
    expect(state.api.updateMaterial).toHaveBeenCalledWith(
      first.materialId,
      expect.objectContaining({ baseColorMapId: again.textureId }),
    );
  });

  it('needs no texture for Solid Color', async () => {
    const state = fakeApi();
    const result = await run(state, 'engine', { style: 'solid' });
    expect(result).toMatchObject({ textureId: null, materialId: 'mat_modgrid_solid' });
    expect(state.api.importTexture).not.toHaveBeenCalled();
  });
});
