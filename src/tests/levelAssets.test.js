import { describe, expect, it } from 'vitest';
import {
  LEVELS_FOLDER,
  PROJECT_LEVELS_FOLDER,
  ENGINE_LEVELS_FOLDER,
  ensureLevelAssets,
  isLevelAssetDiskPath,
  levelAssetIdFromRel,
  levelPublicUrl,
  levelRegistryEntryFromDiskPath,
} from '../assets/levelAssets.js';
import { ASSET_KINDS, folderForKind } from '../assets/AssetRegistry.js';
import { canonicalizeContentFolderPath } from '../assets/assetDiskLayout.js';

describe('levelAssets', () => {
  it('maps Levels folder and public URLs under content roots', () => {
    expect(LEVELS_FOLDER).toBe(PROJECT_LEVELS_FOLDER);
    expect(folderForKind(ASSET_KINDS.level)).toBe(PROJECT_LEVELS_FOLDER);
    expect(canonicalizeContentFolderPath('Project Content/levels/tutorials'))
      .toBe('Project Content/Levels/tutorials');
    expect(levelPublicUrl('test-room')).toBe('/assets/Project%20Content/Levels/test-room.json');
    expect(levelPublicUrl('a b')).toBe('/assets/Project%20Content/Levels/a%20b.json');
    expect(levelPublicUrl('tutorials/empty.json'))
      .toBe('/assets/Engine%20Content/Levels/tutorials/empty.json');
  });

  it('builds registry entries from disk paths', () => {
    expect(isLevelAssetDiskPath('Project Content/Levels/test-room.json')).toBe(true);
    expect(isLevelAssetDiskPath('Levels/test-room.json')).toBe(true);
    expect(isLevelAssetDiskPath('Controllers/x.json')).toBe(false);
    const entry = levelRegistryEntryFromDiskPath('Engine Content/Levels/tutorials/empty.json');
    expect(entry.kind).toBe('level');
    expect(entry.folder).toBe(`${ENGINE_LEVELS_FOLDER}/tutorials`);
    expect(entry.name).toBe('empty');
    expect(entry.id).toBe(levelAssetIdFromRel('tutorials/empty.json'));
  });

  it('ensureLevelAssets registers disk levels and drops missing ones', () => {
    const registry = {
      folders: ['Project Content/Meshes'],
      assets: [
        { id: 'mesh.a', kind: 'mesh', name: 'A', folder: 'Project Content/Meshes', path: 'Project Content/Meshes/a.glb' },
        {
          id: 'level_gone',
          kind: 'level',
          name: 'gone',
          folder: PROJECT_LEVELS_FOLDER,
          path: `${PROJECT_LEVELS_FOLDER}/gone.json`,
        },
      ],
    };
    const next = ensureLevelAssets(registry, [
      `${PROJECT_LEVELS_FOLDER}/test-room.json`,
      `${ENGINE_LEVELS_FOLDER}/tutorials/empty.json`,
      'Engine Content/Controllers/controller_firstPerson.json',
    ]);
    expect(next.assets.some((a) => a.id === 'mesh.a')).toBe(true);
    expect(next.assets.some((a) => a.id === 'level_gone')).toBe(false);
    expect(next.assets.filter((a) => a.kind === 'level')).toHaveLength(2);
    expect(next.folders).toContain(PROJECT_LEVELS_FOLDER);
    expect(next.folders).toContain(`${ENGINE_LEVELS_FOLDER}/tutorials`);
  });

  it('does not re-register leftover root Levels/ files into the Content Browser', () => {
    const next = ensureLevelAssets({ folders: [], assets: [] }, [
      'Levels/untitled.json',
      `${PROJECT_LEVELS_FOLDER}/test-room.json`,
    ]);
    expect(next.assets.map((a) => a.path)).toEqual([`${PROJECT_LEVELS_FOLDER}/test-room.json`]);
    expect(next.folders).not.toContain('Levels');
  });
});
