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
import { Actor } from '../core/Actor.js';
import { World } from '../core/World.js';
import { instantiatePrefab, syncPrefabInstances } from '../prefabs/prefabOps.js';

const destinations = defaultDestinations('engine');

const prefabAsset = (id, name, folder = destinations.pieces) => ({ id, kind: 'prefab', name, folder });

describe('modular piece export planning', () => {
  it('defaults to Engine Content and keeps the pieces folder in one root', () => {
    expect(destinations).toEqual({
      pieces: 'Engine Content/Modular Pieces',
    });
    expect(validateDestinations(destinations)).toEqual([]);
    expect(validateDestinations(defaultDestinations('project'))).toEqual([]);
    expect(validateDestinations({ pieces: 'Materials' })[0]).toMatch(/inside/);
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
      .toMatchObject({ create: 1, overwrite: 1, skip: 1 });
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
      fetchPrefab: vi.fn(async (id) => buildPiecePrefab({
        row: createPieceRow({}), name: 'Saved', materialId: null, textureAssetId: null, prefabId: id,
      })),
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

  it('keeps placed instances linked after an overwrite, with settings the row does not carry', async () => {
    const state = fakeApi();
    state.registry.assets.push(prefabAsset('prefab_box', 'Box_128x128x128'));
    const saved = buildPiecePrefab({
      row: createPieceRow({}), name: 'Box_128x128x128', materialId: 'mat_old', textureAssetId: null, prefabId: 'prefab_box',
    });
    saved.createdAt = 1234;
    saved.actors[0].components[0].collidable = false;
    saved.actors.push({ ...new Actor({ name: 'Lamp' }).toJSON(), id: 'tpl_lamp', parentId: saved.actors[0].id });
    state.api.fetchPrefab = vi.fn(async () => structuredClone(saved));

    const world = new World({ name: 'level' });
    const placed = instantiatePrefab(saved, world, { position: { x: 500, y: 0, z: 0 } });

    const row = createPieceRow({ params: { width: 256 }, autoName: false, name: 'Box_128x128x128' });
    await exportRows(state, [row], { [row.id]: 'overwrite' });
    const next = state.api.updatePrefab.mock.calls[0][1];

    expect(next.rootTemplateIds).toEqual(saved.rootTemplateIds);
    expect(next.actors.map((a) => a.id)).toEqual(saved.actors.map((a) => a.id));
    expect(next.createdAt).toBe(1234);
    expect(next.actors[0].components[0]).toMatchObject({
      id: saved.actors[0].components[0].id,
      collidable: false,
      materialId: 'mat_old',
      dimensionsEu: { x: 256, y: 128, z: 128 },
    });

    expect(syncPrefabInstances(world, next).updated).toBe(1);
    expect(world.actors.map((a) => a.id).sort()).toEqual(placed.actors.map((a) => a.id).sort());
    const root = world.getActor(placed.rootActorIds[0]);
    expect(root.components[0].params.width).toBe(256);
    expect(root.transform.position.x).toBe(500);
  });

  it('keeps a material assigned to the saved prefab unless the measuring grid changes', async () => {
    const overwrite = async ({ saved, row }) => {
      const state = fakeApi();
      state.registry.assets.push(
        prefabAsset('prefab_box', 'Box_128x128x128'),
        { id: 'tex_measure_1024', kind: 'texture' },
        { id: 'mat_measure_1024', kind: 'material' },
      );
      state.api.fetchPrefab = vi.fn(async () => buildPiecePrefab({
        row: createPieceRow({}), name: 'Box_128x128x128', textureAssetId: null, prefabId: 'prefab_box', ...saved,
      }));
      const target = createPieceRow({ autoName: false, name: 'Box_128x128x128', ...row });
      await exportRows(state, [target], { [target.id]: 'overwrite' });
      const { materialId, textureAssetId } = state.api.updatePrefab.mock.calls[0][1].actors[0].components[0];
      return { materialId, textureAssetId };
    };

    expect(await overwrite({ saved: { materialId: 'mat_brick' } }))
      .toEqual({ materialId: 'mat_brick', textureAssetId: null });
    expect(await overwrite({ saved: { materialId: null } }))
      .toEqual({ materialId: null, textureAssetId: null });
    expect(await overwrite({ saved: { materialId: 'mat_brick' }, row: { grid: { measure: '1024' } } }))
      .toEqual({ materialId: 'mat_measure_1024', textureAssetId: 'tex_measure_1024' });
    expect(await overwrite({ saved: { materialId: 'mat_modgrid_old', textureAssetId: 'tex_old' } }))
      .toEqual({ materialId: 'mat_measure_2048', textureAssetId: 'tex_measure_2048' });
  });

  it('leaves the saved prefab alone when it cannot be read for an overwrite', async () => {
    const state = fakeApi();
    state.registry.assets.push(prefabAsset('prefab_box', 'Box_128x128x128'));
    state.api.fetchPrefab = vi.fn(async () => { throw new Error('Prefab not found'); });
    const row = createPieceRow({});
    const result = await exportRows(state, [row], { [row.id]: 'overwrite' });
    expect(result.failed.map((f) => f.message)).toEqual(['Prefab not found']);
    expect(state.api.updatePrefab).not.toHaveBeenCalled();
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
