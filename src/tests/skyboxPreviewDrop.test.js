import { describe, expect, it } from 'vitest';
import {
  ASSET_DRAG_MIME,
  ASSET_DRAG_MIME_SKYBOX,
  ASSET_DRAG_MIME_TEXTURE,
} from '../assets/assetCatalog.js';
import {
  dataTransferHasSkyPreviewDrop,
  skyPreviewDropFromDataTransfer,
} from '../editor/skybox/skyboxPreviewDrop.js';

function fakeTransfer(map = {}, types = Object.keys(map)) {
  return {
    types,
    getData: (mime) => map[mime] || '',
  };
}

const registry = {
  assets: [
    {
      id: 'sky_dawn',
      kind: 'skybox',
      name: 'Dawn',
      meta: {
        type: 'skybox',
        imageAssetId: null,
        backgroundColor: '#f2b8a2',
        groundColor: '#3c3c3c',
        rotation: 12,
        exposure: 1.2,
        lighting: {
          keyColor: '#ffc9a0',
          keyIntensity: 1.6,
          keyDirection: [0.9, 0.3, 0.2],
          fillIntensity: 0.4,
          rimIntensity: 0.4,
          ambientColor: '#f0c8b8',
          ambientIntensity: 0.35,
        },
      },
    },
    {
      id: 'tex_hdr',
      kind: 'texture',
      name: 'Studio HDR',
      path: 'Textures/studio.hdr',
      meta: { skyImage: true },
    },
    {
      id: 'tex_wood',
      kind: 'texture',
      name: 'Wood',
      path: 'Textures/wood.png',
      meta: {},
    },
  ],
};

describe('skyboxPreviewDrop', () => {
  it('detects Skybox and sky-texture drag kinds during dragover', () => {
    expect(dataTransferHasSkyPreviewDrop(fakeTransfer({ [ASSET_DRAG_MIME_SKYBOX]: 'sky_dawn' }))).toBe(true);
    expect(dataTransferHasSkyPreviewDrop(fakeTransfer({ [ASSET_DRAG_MIME_TEXTURE]: 'tex_hdr' }))).toBe(true);
    expect(dataTransferHasSkyPreviewDrop(fakeTransfer({ [ASSET_DRAG_MIME]: '{}' }, [ASSET_DRAG_MIME]))).toBe(false);
  });

  it('applies a dropped Skybox look onto the open draft', () => {
    const result = skyPreviewDropFromDataTransfer(
      fakeTransfer({ [ASSET_DRAG_MIME_SKYBOX]: 'sky_dawn' }),
      registry,
    );
    expect(result.error).toBeUndefined();
    expect(result.label).toBe('Dawn');
    expect(result.patch.backgroundColor).toBe('#f2b8a2');
    expect(result.patch.rotation).toBe(12);
    expect(result.patch.imageAssetId).toBeNull();
    expect(result.patch.lighting.keyIntensity).toBe(1.6);
  });

  it('sets imageAssetId from a sky image texture', () => {
    const result = skyPreviewDropFromDataTransfer(
      fakeTransfer({ [ASSET_DRAG_MIME_TEXTURE]: 'tex_hdr' }),
      registry,
    );
    expect(result.patch).toEqual({ imageAssetId: 'tex_hdr' });
  });

  it('refuses a non-sky texture', () => {
    const result = skyPreviewDropFromDataTransfer(
      fakeTransfer({ [ASSET_DRAG_MIME_TEXTURE]: 'tex_wood' }),
      registry,
    );
    expect(result.error).toMatch(/sky image/i);
  });
});
