import { describe, expect, it, vi } from 'vitest';
import { ASSET_DRAG_MIME } from '../assets/assetCatalog.js';
import { normalizePrefabDefinition } from '../prefabs/PrefabDefinition.js';
import { createOwnedMapSession } from '../editor/ownedMap/ownedMapSession.js';
import {
  dataTransferHasOwnedMapDrop,
  ownedMapDropFromDataTransfer,
  placeOwnedMapDrop,
  resolveOwnedMapSurfacePose,
} from '../editor/ownedMap/ownedMapPlacement.js';

function fakeTransfer(map = {}, types = Object.keys(map)) {
  return { types, getData: (mime) => map[mime] || '' };
}

const drag = (id, kind, name) => fakeTransfer({ [ASSET_DRAG_MIME]: JSON.stringify({ id, kind, name }) });

const registry = {
  assets: [
    { id: 'mesh_crate', kind: 'mesh', name: 'Crate' },
    { id: 'prefab_crate', kind: 'prefab', name: 'Crate Prefab' },
    { id: 'fx_fire', kind: 'particle', name: 'Fire' },
    { id: 'mat_1', kind: 'material', name: 'Mat' },
  ],
};

const pose = { valid: true, position: { x: 25, y: 0, z: 50 }, rotation: { x: 0, y: 0, z: 0 } };

function meshPrefab(id, extra = {}) {
  const source = createOwnedMapSession();
  const actor = source.placeMeshAsset({ id: 'mesh_crate', name: 'Crate' }, { x: 0, y: 0, z: 0 });
  return normalizePrefabDefinition({
    id,
    name: id,
    actors: [actor.toJSON()],
    schemaVersion: 2,
    ...extra,
  });
}

describe('ownedMapPlacement', () => {
  it('accepts an Asset Viewer drag', () => {
    expect(dataTransferHasOwnedMapDrop(fakeTransfer({ [ASSET_DRAG_MIME]: '{}' }))).toBe(true);
    expect(dataTransferHasOwnedMapDrop(fakeTransfer({}, []))).toBe(false);
  });

  it('resolves a static mesh, prefab, or particle FX', () => {
    for (const [id, kind] of [['mesh_crate', 'mesh'], ['prefab_crate', 'prefab'], ['fx_fire', 'particle']]) {
      expect(ownedMapDropFromDataTransfer(drag(id, kind), registry))
        .toMatchObject({ action: 'place', assetKind: kind, assetId: id });
    }
  });

  it('refuses other kinds unless the editor ignores them', () => {
    expect(ownedMapDropFromDataTransfer(drag('mat_1', 'material'), registry, { targetLabel: 'Prefab' }).error)
      .toMatch(/Prefab/);
    expect(ownedMapDropFromDataTransfer(drag('mat_1', 'material'), registry, { ignoreKinds: ['material'] }))
      .toBeNull();
  });

  it('falls back to the construction plane when the scene has no hits', () => {
    const sceneView = {
      pickWorldHits: vi.fn(() => []),
      pickConstructionPoint: vi.fn(() => ({ x: 100, y: 0, z: -50 })),
      camera: {},
    };
    const hit = resolveOwnedMapSurfacePose(
      sceneView, 0, 0, sceneView.camera, { placement: 'upright' }, { gridSize: 25, gridSnap: false },
    );
    expect(hit.valid).toBe(true);
    expect(hit.position).toEqual({ x: 100, y: 0, z: -50 });
  });

  it('places meshes and particle FX on the session', async () => {
    const session = createOwnedMapSession();
    session.loadEmpty('map');
    for (const [id, kind] of [['mesh_crate', 'mesh'], ['fx_fire', 'particle']]) {
      const drop = ownedMapDropFromDataTransfer(drag(id, kind), registry);
      const { placed } = await placeOwnedMapDrop({ session, drop, pose });
      expect(placed, kind).toBeTruthy();
    }
    expect(session.world.actors).toHaveLength(2);
  });

  it('places a prefab instance through its parent', async () => {
    const parent = meshPrefab('prefab_parent');
    const child = normalizePrefabDefinition({ id: 'prefab_crate', name: 'Child', parentId: 'prefab_parent', actors: [] });
    const defs = { prefab_parent: parent, prefab_crate: child };
    const session = createOwnedMapSession();
    session.loadEmpty('map');
    const drop = ownedMapDropFromDataTransfer(drag('prefab_crate', 'prefab'), registry);
    const { placed } = await placeOwnedMapDrop({
      session, drop, pose, getPrefabDefinition: async (id) => defs[id],
    });
    expect(placed).toBeTruthy();
    expect(session.world.actors.length).toBeGreaterThan(0);
  });

  it('places nothing when the editor refuses a prefab', async () => {
    const session = createOwnedMapSession();
    session.loadEmpty('map');
    const drop = ownedMapDropFromDataTransfer(drag('prefab_crate', 'prefab'), registry);
    const result = await placeOwnedMapDrop({
      session, drop, pose, getPrefabDefinition: vi.fn(), checkPrefab: async () => 'No nesting.',
    });
    expect(result).toEqual({ placed: null, refused: 'No nesting.' });
    expect(session.world.actors).toHaveLength(0);
  });
});
