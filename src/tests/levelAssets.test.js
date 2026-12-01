import { describe, expect, it } from 'vitest';
import {
  LEVELS_FOLDER,
  ensureLevelAssets,
  isLevelAssetDiskPath,
  levelAssetIdFromRel,
  levelPublicUrl,
  levelRegistryEntryFromDiskPath,
} from '../assets/levelAssets.js';
import { ASSET_KINDS, folderForKind } from '../assets/AssetRegistry.js';
import { canonicalizeContentFolderPath } from '../assets/assetDiskLayout.js';

describe('levelAssets', () => {
  it('maps Levels folder and public URLs', () => {
    expect(LEVELS_FOLDER).toBe('Levels');
    expect(folderForKind(ASSET_KINDS.level)).toBe('Levels');
    expect(canonicalizeContentFolderPath('levels/tutorials')).toBe('Levels/tutorials');
    expect(levelPublicUrl('test-room')).toBe('/assets/Levels/test-room.json');
    expect(levelPublicUrl('a b')).toBe('/assets/Levels/a%20b.json');
    expect(levelPublicUrl('tutorials/empty.json')).toBe('/assets/Levels/tutorials/empty.json');
  });

  it('builds registry entries from disk paths', () => {
    expect(isLevelAssetDiskPath('Levels/test-room.json')).toBe(true);
    expect(isLevelAssetDiskPath('Controllers/x.json')).toBe(false);
    const entry = levelRegistryEntryFromDiskPath('Levels/tutorials/empty.json');
    expect(entry.kind).toBe('level');
    expect(entry.folder).toBe('Levels/tutorials');
    expect(entry.name).toBe('empty');
    expect(entry.id).toBe(levelAssetIdFromRel('tutorials/empty.json'));
  });

  it('ensureLevelAssets registers disk levels and drops missing ones', () => {
    const registry = {
      folders: ['Meshes'],
      assets: [
        { id: 'mesh.a', kind: 'mesh', name: 'A', folder: 'Meshes', path: 'meshes/a.glb' },
        {
          id: 'level_gone',
          kind: 'level',
          name: 'gone',
          folder: 'Levels',
          path: 'Levels/gone.json',
        },
      ],
    };
    const next = ensureLevelAssets(registry, [
      'Levels/test-room.json',
      'Levels/tutorials/empty.json',
      'Controllers/controller_firstPerson.json',
    ]);
    expect(next.assets.some((a) => a.id === 'mesh.a')).toBe(true);
    expect(next.assets.some((a) => a.id === 'level_gone')).toBe(false);
    expect(next.assets.filter((a) => a.kind === 'level')).toHaveLength(2);
    expect(next.folders).toContain('Levels');
    expect(next.folders).toContain('Levels/tutorials');
  });
});
