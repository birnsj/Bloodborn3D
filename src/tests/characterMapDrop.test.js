/**
 * Characters preview drops: a skeletal mesh still assigns the body. Static meshes,
 * prefabs and particle FX place onto the character's editor map.
 */
import { describe, expect, it } from 'vitest';
import { ASSET_DRAG_MIME } from '../assets/assetCatalog.js';
import { characterMapDropFromDataTransfer } from '../editor/characters/characterMapDrop.js';

function fakeTransfer(map = {}, types = Object.keys(map)) {
  return {
    types,
    getData: (mime) => map[mime] || '',
  };
}

const registry = {
  assets: [
    {
      id: 'mesh_hero',
      kind: 'mesh',
      name: 'Hero',
      tags: ['rigged'],
      meta: { hasSkinned: true },
    },
    {
      id: 'mesh_crate',
      kind: 'mesh',
      name: 'Crate',
      tags: [],
      meta: {},
    },
    {
      id: 'prefab_crate',
      kind: 'prefab',
      name: 'Crate Prefab',
    },
    {
      id: 'fx_fire',
      kind: 'particle',
      name: 'Fire',
    },
    {
      id: 'mat_1',
      kind: 'material',
      name: 'Mat',
    },
  ],
};

describe('characterMapDrop', () => {
  it('assigns a skeletal mesh to the character body', () => {
    const result = characterMapDropFromDataTransfer(
      fakeTransfer({
        [ASSET_DRAG_MIME]: JSON.stringify({ id: 'mesh_hero', kind: 'mesh', name: 'Hero' }),
      }),
      registry,
    );
    expect(result.action).toBe('assign-mesh');
    expect(result.meshAssetId).toBe('mesh_hero');
  });

  it('places a static mesh, prefab, or particle FX on the character map', () => {
    expect(characterMapDropFromDataTransfer(
      fakeTransfer({
        [ASSET_DRAG_MIME]: JSON.stringify({ id: 'mesh_crate', kind: 'mesh', name: 'Crate' }),
      }),
      registry,
    )).toMatchObject({ action: 'place', assetKind: 'mesh', assetId: 'mesh_crate' });

    expect(characterMapDropFromDataTransfer(
      fakeTransfer({
        [ASSET_DRAG_MIME]: JSON.stringify({ id: 'prefab_crate', kind: 'prefab' }),
      }),
      registry,
    )).toMatchObject({ action: 'place', assetKind: 'prefab', assetId: 'prefab_crate' });

    expect(characterMapDropFromDataTransfer(
      fakeTransfer({
        [ASSET_DRAG_MIME]: JSON.stringify({ id: 'fx_fire', kind: 'particle' }),
      }),
      registry,
    )).toMatchObject({ action: 'place', assetKind: 'particle', assetId: 'fx_fire' });
  });

  it('refuses drops that are not map placeables', () => {
    expect(characterMapDropFromDataTransfer(
      fakeTransfer({
        [ASSET_DRAG_MIME]: JSON.stringify({ id: 'mat_1', kind: 'material' }),
      }),
      registry,
    ).error).toMatch(/mesh, prefab, or particle/i);
  });
});
