import { describe, expect, it, vi } from 'vitest';
import {
  actionFor,
  buildExportPlan,
  defaultDestinations,
  summarizeExport,
  validateDestinations,
} from '../editor/modularPieces/exportPlan.js';
import { buildPiecePrefab, runExport } from '../editor/modularPieces/exportWriter.js';
import { createPieceRow } from '../editor/modularPieces/draftStore.js';

const destinations = defaultDestinations('engine');

const prefabAsset = (id, name, folder = destinations.pieces) => ({ id, kind: 'prefab', name, folder });

describe('modular piece export planning', () => {
  it('defaults to Engine Content and keeps both folders in one root', () => {
    expect(destinations).toEqual({
      pieces: 'Engine Content/Modular Pieces',
      textures: 'Engine Content/Modular Pieces/Textures',
    });
    expect(validateDestinations(destinations)).toEqual([]);
    expect(validateDestinations(defaultDestinations('project'))).toEqual([]);
    expect(validateDestinations({ pieces: destinations.pieces, textures: 'Project Content/T' })[0])
      .toMatch(/same content root/);
    expect(validateDestinations({ pieces: 'Materials', textures: 'Materials' })[0]).toMatch(/inside/);
  });

  it('finds name and re-export conflicts and skips them unless told otherwise', () => {
    const sameName = createPieceRow({});
    const renamed = createPieceRow({
      shape: 'sphere',
      autoName: false,
      name: 'Orb',
      exports: [{ prefabId: 'prefab_old' }],
    });
    const twin = createPieceRow({});
    const broken = createPieceRow({ params: { width: 0 } });
    const registry = {
      assets: [prefabAsset('prefab_box', 'Box_128x128x128'), prefabAsset('prefab_old', 'Sphere_R64')],
    };
    const plan = buildExportPlan({ rows: [sameName, renamed, twin, broken], registry, destinations });

    expect(plan.items[0].conflict).toMatchObject({ prefabId: 'prefab_box', reason: 'name' });
    expect(plan.items[1].conflict).toMatchObject({ prefabId: 'prefab_old', reason: 'previous' });
    expect(plan.items[2].conflict).toBeNull();
    expect(plan.items[2].createName).toBe('Box_128x128x128 (3)');
    expect(plan.invalid).toHaveLength(1);
    expect(actionFor(plan.items[0], {})).toBe('skip');
    expect(summarizeExport({ plan, actions: { [sameName.id]: 'overwrite' }, registry }))
      .toMatchObject({ create: 1, overwrite: 1, skip: 1, newTextures: 0, newMaterials: 0 });
  });

  it('ignores same-named prefabs in other folders', () => {
    const registry = { assets: [prefabAsset('p', 'Box_128x128x128', 'Project Content/Modular Pieces')] };
    const plan = buildExportPlan({ rows: [createPieceRow({})], registry, destinations });
    expect(plan.items[0].conflict).toBeNull();
  });
});

describe('modular piece export writing', () => {
  const measureAssets = [
    { id: 'tex_measure_2048', kind: 'texture', folder: 'Engine Content/Modular Pieces/Textures' },
    { id: 'mat_measure_2048', kind: 'material', folder: 'Engine Content/Modular Pieces/Materials' },
  ];

  function fakeApi({ failPrefab = false } = {}) {
    const registry = { folders: ['Engine Content', 'Project Content'], assets: [...measureAssets] };
    const calls = [];
    let n = 0;
    const api = {
      createFolder: vi.fn(async ({ parent, name }) => {
        calls.push('folder');
        registry.folders.push(`${parent}/${name}`);
      }),
      importTexture: vi.fn(async (file, { folder }) => {
        calls.push('texture');
        const asset = { id: `tex_${n += 1}`, kind: 'texture', folder, meta: {} };
        registry.assets.push(asset);
        return { asset, registry };
      }),
      patchTextureMeta: vi.fn(async (id, meta) => {
        Object.assign(registry.assets.find((a) => a.id === id).meta, meta);
        return { registry };
      }),
      createMaterial: vi.fn(async ({ id, folder }) => {
        calls.push('material');
        registry.assets.push({ id, kind: 'material', folder });
        return { registry };
      }),
      updateMaterial: vi.fn(async () => ({ registry })),
      createPrefab: vi.fn(async (body) => {
        calls.push('prefab');
        if (failPrefab) throw new Error('disk full');
        const asset = { id: body.id, kind: 'prefab', name: body.name, folder: body.folder };
        registry.assets.push(asset);
        return { asset, definition: body, registry };
      }),
      updatePrefab: vi.fn(async (id, body) => ({
        asset: { id, kind: 'prefab', name: body.name, folder: destinations.pieces },
        definition: body,
        registry,
      })),
      bakeThumbnail: vi.fn(async () => null),
    };
    return { registry, api, calls };
  }

  const exportRows = (state, rows, actions = {}) => runExport({
    plan: buildExportPlan({ rows, registry: state.registry, destinations }),
    actions,
    destinations,
    registry: state.registry,
    api: state.api,
  });

  it('writes the pieces folder, then prefabs that use Measure 2048', async () => {
    const state = fakeApi();
    const rows = [createPieceRow({}), createPieceRow({ shape: 'arch' })];
    const result = await exportRows(state, rows);

    expect(result.exported).toHaveLength(2);
    expect(state.calls).toEqual(['folder', 'prefab', 'prefab']);
    expect(state.api.importTexture).not.toHaveBeenCalled();
    expect(state.api.createMaterial).not.toHaveBeenCalled();

    const definition = state.api.createPrefab.mock.calls[0][0];
    const [component] = definition.actors[0].components;
    expect(component).toMatchObject({
      type: 'ModularPiece',
      materialId: 'mat_measure_2048',
      textureAssetId: 'tex_measure_2048',
      dimensionsEu: { x: 128, y: 128, z: 128 },
      pivot: 'bottom-center',
    });
    expect(definition.folder).toBe(destinations.pieces);
  });

  it('writes nothing when every item is skipped', async () => {
    const state = fakeApi();
    state.registry.assets.push(prefabAsset('prefab_box', 'Box_128x128x128'));
    const result = await exportRows(state, [createPieceRow({})]);
    expect(result).toMatchObject({ exported: [], skipped: 1 });
    expect(state.calls).toEqual([]);
  });

  it('overwrites in place, keeping the prefab id', async () => {
    const state = fakeApi();
    state.registry.assets.push(prefabAsset('prefab_box', 'Box_128x128x128'));
    const row = createPieceRow({});
    const result = await exportRows(state, [row], { [row.id]: 'overwrite' });
    expect(state.api.updatePrefab).toHaveBeenCalledWith('prefab_box', expect.objectContaining({ id: 'prefab_box' }));
    expect(state.api.createPrefab).not.toHaveBeenCalled();
    expect(result.exported[0]).toMatchObject({ prefabId: 'prefab_box', overwritten: true });
  });

  it('reports a failed piece and carries on', async () => {
    const state = fakeApi({ failPrefab: true });
    const result = await exportRows(state, [createPieceRow({}), createPieceRow({ shape: 'cone' })]);
    expect(result.failed.map((f) => f.message)).toEqual(['disk full', 'disk full']);
    expect(state.api.createPrefab).toHaveBeenCalledTimes(2);
  });

  it('records the piece name and automatic-naming state in the prefab', () => {
    const row = createPieceRow({ autoName: false, name: 'Plinth' });
    const definition = buildPiecePrefab({ row, name: 'Plinth', materialId: 'mat_a', textureAssetId: null });
    expect(definition.name).toBe('Plinth');
    expect(definition.actors[0].components[0].naming).toEqual({ auto: false });
  });
});
