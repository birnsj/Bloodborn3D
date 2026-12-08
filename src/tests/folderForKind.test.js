import { describe, expect, it } from 'vitest';
import { ASSET_KINDS, folderForKind, normalizeRegistry } from '../assets/AssetRegistry.js';
import { toCatalogAsset } from '../assets/assetCatalog.js';

describe('folderForKind (shared AssetRegistry helper)', () => {
  it('maps known kinds under Project/Engine Content roots', () => {
    expect(folderForKind(ASSET_KINDS.texture)).toBe('Project Content/Textures');
    expect(folderForKind(ASSET_KINDS.mesh)).toBe('Project Content/Meshes');
    expect(folderForKind(ASSET_KINDS.material)).toBe('Project Content/Materials');
    expect(folderForKind(ASSET_KINDS.prefab)).toBe('Project Content/Prefabs');
    expect(folderForKind(ASSET_KINDS.audio)).toBe('Project Content/Sounds');
    expect(folderForKind(ASSET_KINDS.video)).toBe('Project Content/Videos');
    expect(folderForKind(ASSET_KINDS.controller)).toBe('Engine Content/Controllers');
    expect(folderForKind(ASSET_KINDS.skybox)).toBe('Engine Content/Skyboxes');
    expect(folderForKind(ASSET_KINDS.lensflare)).toBe('Engine Content/Lensflares');
    expect(folderForKind(ASSET_KINDS.level)).toBe('Project Content/Levels');
    expect(folderForKind('unknown')).toBe('Project Content/Misc');
    expect(folderForKind(undefined)).toBe('Project Content/Misc');
  });

  it('normalizeRegistry and catalog share the same defaults', () => {
    const reg = normalizeRegistry({
      assets: [
        { id: 't1', kind: ASSET_KINDS.texture, name: 'T', path: 'textures/t.png' },
        { id: 'm1', kind: ASSET_KINDS.mesh, name: 'M', path: 'meshes/m.glb' },
      ],
    });
    expect(reg.assets[0].folder).toBe('Project Content/Textures');
    expect(reg.assets[1].folder).toBe('Project Content/Meshes');
    expect(toCatalogAsset(reg.assets[0]).folder).toBe('Project Content/Textures');
    expect(toCatalogAsset({ id: 'x', kind: ASSET_KINDS.prefab, name: 'P' }).folder)
      .toBe('Project Content/Prefabs');
  });

  it('preserves an explicit folder over the kind default', () => {
    const entry = {
      id: 't2',
      kind: ASSET_KINDS.texture,
      name: 'Custom',
      folder: 'Project Content/Textures/Walls',
      path: 'Project Content/Textures/c.png',
    };
    expect(normalizeRegistry({ assets: [entry] }).assets[0].folder)
      .toBe('Project Content/Textures/Walls');
    expect(toCatalogAsset(entry).folder).toBe('Project Content/Textures/Walls');
  });
});
