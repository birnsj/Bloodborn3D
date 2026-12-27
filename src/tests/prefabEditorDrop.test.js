/**
 * Prefab Editor preview drops: static meshes, prefabs and particle FX place onto
 * the open Prefab map, the same placeables Avatars and Sky Works accept.
 */
import { describe, expect, it } from 'vitest';
import { ASSET_DRAG_MIME } from '../assets/assetCatalog.js';
import {
  dataTransferHasPrefabEditorDrop,
  prefabEditorDropFromDataTransfer,
} from '../editor/prefabs/prefabEditorDrop.js';

function fakeTransfer(map = {}, types = Object.keys(map)) {
  return {
    types,
    getData: (mime) => map[mime] || '',
  };
}

const registry = {
  assets: [
    { id: 'mesh_crate', kind: 'mesh', name: 'Crate' },
    { id: 'prefab_crate', kind: 'prefab', name: 'Crate Prefab' },
    { id: 'fx_fire', kind: 'particle', name: 'Fire' },
    { id: 'mat_1', kind: 'material', name: 'Mat' },
  ],
};

describe('prefabEditorDrop', () => {
  it('accepts an Asset Viewer drag', () => {
    expect(dataTransferHasPrefabEditorDrop(fakeTransfer({ [ASSET_DRAG_MIME]: '{}' }, [ASSET_DRAG_MIME]))).toBe(true);
    expect(dataTransferHasPrefabEditorDrop(fakeTransfer({}, []))).toBe(false);
  });

  it('places a static mesh, prefab, or particle FX on the Prefab', () => {
    expect(prefabEditorDropFromDataTransfer(
      fakeTransfer({
        [ASSET_DRAG_MIME]: JSON.stringify({ id: 'mesh_crate', kind: 'mesh', name: 'Crate' }),
      }),
      registry,
    )).toMatchObject({ action: 'place', assetKind: 'mesh', assetId: 'mesh_crate' });

    expect(prefabEditorDropFromDataTransfer(
      fakeTransfer({
        [ASSET_DRAG_MIME]: JSON.stringify({ id: 'prefab_crate', kind: 'prefab' }),
      }),
      registry,
    )).toMatchObject({ action: 'place', assetKind: 'prefab', assetId: 'prefab_crate' });

    expect(prefabEditorDropFromDataTransfer(
      fakeTransfer({
        [ASSET_DRAG_MIME]: JSON.stringify({ id: 'fx_fire', kind: 'particle' }),
      }),
      registry,
    )).toMatchObject({ action: 'place', assetKind: 'particle', assetId: 'fx_fire' });
  });

  it('refuses drops that are not Prefab placeables', () => {
    expect(prefabEditorDropFromDataTransfer(
      fakeTransfer({
        [ASSET_DRAG_MIME]: JSON.stringify({ id: 'mat_1', kind: 'material' }),
      }),
      registry,
    ).error).toMatch(/Prefab/i);
  });
});
