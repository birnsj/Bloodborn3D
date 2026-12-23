import { describe, expect, it } from 'vitest';
import {
  ASSET_TYPE_FILTER_IDS,
  allAssetTypesEnabled,
  assetMatchesTypeFilter,
  assetTypeFilterId,
} from '../assets/assetTypeFilter.js';

describe('asset type filter', () => {
  it('lists every Content Browser object type plus timelines and canvases', () => {
    expect(ASSET_TYPE_FILTER_IDS).toEqual([
      'mesh',
      'material',
      'texture',
      'environment',
      'prefab',
      'particle',
      'level',
      'audio',
      'video',
      'timeline',
      'canvas',
      'ai',
      'lensflare',
      'skybox',
      'controller',
    ]);
  });

  it('classifies environments, AI Assets, and ordinary kinds', () => {
    expect(assetTypeFilterId({
      kind: 'texture',
      folder: 'Project Content/Environments',
      path: 'assets/env/studio.hdr',
    })).toBe('environment');
    expect(assetTypeFilterId({
      kind: 'mesh',
      folder: 'Project Content/AI Assets/Props',
    })).toBe('ai');
    expect(assetTypeFilterId({
      kind: 'texture',
      folder: 'Project Content/Textures',
      path: 'assets/wall.png',
    })).toBe('texture');
    expect(assetTypeFilterId({ kind: 'timeline', folder: 'Project Content/Timelines' })).toBe('timeline');
  });

  it('shows every asset when all types are checked, and hides unchecked types', () => {
    const mesh = { kind: 'mesh', folder: 'Project Content/Meshes' };
    const material = { kind: 'material', folder: 'Project Content/Materials' };
    expect(allAssetTypesEnabled(new Set(ASSET_TYPE_FILTER_IDS))).toBe(true);
    expect(assetMatchesTypeFilter(mesh, new Set(ASSET_TYPE_FILTER_IDS))).toBe(true);
    expect(assetMatchesTypeFilter(mesh, new Set(['material']))).toBe(false);
    expect(assetMatchesTypeFilter(material, new Set(['material']))).toBe(true);
  });
});
