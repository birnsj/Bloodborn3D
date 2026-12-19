import { describe, expect, it } from 'vitest';
import { ASSET_DRAG_MIME } from '../assets/assetCatalog.js';
import {
  charactersPreviewDropFromDataTransfer,
  dataTransferHasCharactersPreviewDrop,
} from '../editor/characters/charactersPreviewDrop.js';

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
      id: 'mat_1',
      kind: 'material',
      name: 'Mat',
    },
  ],
};

describe('charactersPreviewDrop', () => {
  it('detects Asset Viewer asset drags', () => {
    expect(dataTransferHasCharactersPreviewDrop(
      fakeTransfer({ [ASSET_DRAG_MIME]: '{}' }, [ASSET_DRAG_MIME]),
    )).toBe(true);
    expect(dataTransferHasCharactersPreviewDrop(fakeTransfer({}, []))).toBe(false);
  });

  it('assigns a skeletal mesh', () => {
    const result = charactersPreviewDropFromDataTransfer(
      fakeTransfer({
        [ASSET_DRAG_MIME]: JSON.stringify({ id: 'mesh_hero', kind: 'mesh', name: 'Hero' }),
      }),
      registry,
    );
    expect(result.error).toBeUndefined();
    expect(result.meshAssetId).toBe('mesh_hero');
    expect(result.label).toBe('Hero');
  });

  it('refuses static meshes and non-meshes', () => {
    expect(charactersPreviewDropFromDataTransfer(
      fakeTransfer({
        [ASSET_DRAG_MIME]: JSON.stringify({ id: 'mesh_crate', kind: 'mesh' }),
      }),
      registry,
    ).error).toMatch(/skinned|rigged/i);

    expect(charactersPreviewDropFromDataTransfer(
      fakeTransfer({
        [ASSET_DRAG_MIME]: JSON.stringify({ id: 'mat_1', kind: 'material' }),
      }),
      registry,
    ).error).toMatch(/skeletal mesh/i);
  });
});
