import { describe, expect, it } from 'vitest';
import { assetTileTypeLabel } from '../editor/assets/assetTileTypeLabel.js';

describe('assetTileTypeLabel', () => {
  it('labels skinned meshes as skeletal mesh', () => {
    expect(assetTileTypeLabel({
      kind: 'mesh',
      type: 'mesh',
      meta: { hasSkinned: true },
    })).toBe('skeletal mesh');
    expect(assetTileTypeLabel({
      type: 'mesh',
      tags: ['rigged'],
    })).toBe('skeletal mesh');
  });

  it('labels non-skinned meshes as static mesh', () => {
    expect(assetTileTypeLabel({
      kind: 'mesh',
      type: 'mesh',
      tags: ['meshy'],
      meta: { meshyResource: 'image-to-3d' },
    })).toBe('static mesh');
  });

  it('keeps material instance and other kinds', () => {
    expect(assetTileTypeLabel({
      kind: 'material',
      type: 'material',
      meta: { parentId: 'mat_parent' },
    })).toBe('material instance');
    expect(assetTileTypeLabel({
      kind: 'material',
      type: 'material',
    })).toBe('material');
    expect(assetTileTypeLabel({ type: 'texture' })).toBe('texture');
    expect(assetTileTypeLabel({ type: 'particle' })).toBe('particle');
    expect(assetTileTypeLabel({ type: 'particle', meta: { flipbook: true } })).toBe('particle · flipbook');
    expect(assetTileTypeLabel(null)).toBe('');
  });
});
