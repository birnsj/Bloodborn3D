import { describe, expect, it } from 'vitest';
import { toCatalogAsset } from '../assets/assetCatalog.js';
import { ASSET_KINDS } from '../assets/AssetRegistry.js';
import {
  firstPrefabMeshAssetId,
  resolvePrefabPreviewPath,
} from '../prefabs/prefabPreview.js';

describe('prefab preview helpers', () => {
  const meshEntry = {
    id: 'mesh_verify_cube',
    kind: ASSET_KINDS.mesh,
    name: 'Cube',
    path: 'meshes/cube.glb',
    meta: { previewPath: 'previews/mesh_verify_cube_mesh.png' },
    updatedAt: 10,
  };

  const prefabDef = {
    id: 'prefab_1',
    actors: [
      {
        id: 'a1',
        components: [{ type: 'StaticMesh', assetId: 'mesh_verify_cube' }],
      },
    ],
  };

  it('finds the first StaticMesh asset id', () => {
    expect(firstPrefabMeshAssetId(prefabDef)).toBe('mesh_verify_cube');
    expect(firstPrefabMeshAssetId({ actors: [{ components: [{ type: 'Brush' }] }] })).toBeNull();
  });

  it('borrows the mesh thumb when the prefab has no previewPath', () => {
    const entry = {
      id: 'prefab_1',
      kind: ASSET_KINDS.prefab,
      name: 'Furniture',
      meta: { actorCount: 1 },
      updatedAt: 20,
    };
    const registry = { assets: [meshEntry, entry] };
    expect(resolvePrefabPreviewPath(entry, prefabDef, registry))
      .toBe('previews/mesh_verify_cube_mesh.png');
    expect(resolvePrefabPreviewPath({
      ...entry,
      meta: { ...entry.meta, previewPath: 'previews/prefab_1_prefab.png' },
    }, prefabDef, registry)).toBe('previews/prefab_1_prefab.png');
  });

  it('catalog shows an image thumb for prefabs with a resolved preview', () => {
    const entry = {
      id: 'prefab_1',
      kind: ASSET_KINDS.prefab,
      name: 'Furniture',
      folder: 'Prefabs',
      path: 'prefabs/prefab_1.json',
      meta: { actorCount: 1 },
      updatedAt: 20,
    };
    const registry = { assets: [meshEntry, entry], folders: ['Prefabs'] };
    const catalog = toCatalogAsset(entry, null, { registry, prefabDef });
    expect(catalog.preview.kind).toBe('image');
    expect(catalog.preview.url).toContain('previews/mesh_verify_cube_mesh.png');
  });

  it('catalog keeps a badge when nothing can resolve a preview', () => {
    const entry = {
      id: 'prefab_brush',
      kind: ASSET_KINDS.prefab,
      name: 'Walls',
      folder: 'Prefabs',
      path: 'prefabs/walls.json',
      meta: { actorCount: 2 },
      updatedAt: 1,
    };
    const catalog = toCatalogAsset(entry, null, {
      registry: { assets: [entry] },
      prefabDef: { id: 'prefab_brush', actors: [{ components: [{ type: 'Brush', size: { x: 1, y: 1, z: 1 } }] }] },
    });
    expect(catalog.preview.kind).toBe('badge');
  });
});
