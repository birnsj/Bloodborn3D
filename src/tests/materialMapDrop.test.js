import { describe, expect, it } from 'vitest';
import {
  ASSET_DRAG_MIME,
  ASSET_DRAG_MIME_TEXTURE,
  TEXTURE_LIBRARY_DRAG_MIME,
} from '../assets/assetCatalog.js';
import {
  dataTransferHasTexture,
  textureIdFromDataTransfer,
} from '../editor/materials/materialMapDrop.js';

function fakeTransfer(entries) {
  const map = new Map(Object.entries(entries));
  return {
    getData: (type) => map.get(type) || '',
    types: [...map.keys()],
  };
}

describe('dataTransferHasTexture', () => {
  it('accepts texture-specific mimes only (not bare asset drag)', () => {
    expect(dataTransferHasTexture(fakeTransfer({ [TEXTURE_LIBRARY_DRAG_MIME]: 'tex_a' }))).toBe(true);
    expect(dataTransferHasTexture(fakeTransfer({ [ASSET_DRAG_MIME_TEXTURE]: 'tex_a' }))).toBe(true);
    expect(dataTransferHasTexture(fakeTransfer({
      [ASSET_DRAG_MIME]: JSON.stringify({ id: 'mat_x', kind: 'material' }),
    }))).toBe(false);
    expect(dataTransferHasTexture(fakeTransfer({
      [ASSET_DRAG_MIME]: JSON.stringify({ id: 'tex_a', kind: 'texture' }),
    }))).toBe(false);
  });
});

describe('textureIdFromDataTransfer', () => {
  const ids = new Set(['tex_brick', 'tex_wood']);

  it('reads Texture Library drag mime', () => {
    const dt = fakeTransfer({ [TEXTURE_LIBRARY_DRAG_MIME]: 'tex_brick' });
    expect(textureIdFromDataTransfer(dt, ids)).toBe('tex_brick');
  });

  it('reads asset texture kind mime', () => {
    const dt = fakeTransfer({ [ASSET_DRAG_MIME_TEXTURE]: 'tex_wood' });
    expect(textureIdFromDataTransfer(dt, ids)).toBe('tex_wood');
  });

  it('reads asset JSON payload when kind is texture', () => {
    const dt = fakeTransfer({
      [ASSET_DRAG_MIME]: JSON.stringify({ id: 'tex_brick', kind: 'texture' }),
    });
    expect(textureIdFromDataTransfer(dt, ids)).toBe('tex_brick');
  });

  it('rejects non-texture asset payloads and unknown ids', () => {
    const mat = fakeTransfer({
      [ASSET_DRAG_MIME]: JSON.stringify({ id: 'mat_x', kind: 'material' }),
    });
    expect(textureIdFromDataTransfer(mat, ids)).toBeNull();
    const unknown = fakeTransfer({ [TEXTURE_LIBRARY_DRAG_MIME]: 'tex_missing' });
    expect(textureIdFromDataTransfer(unknown, ids)).toBeNull();
  });
});
