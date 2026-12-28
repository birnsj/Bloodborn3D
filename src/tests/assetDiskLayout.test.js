import { describe, expect, it } from 'vitest';
import {
  assetPathInFolder,
  canonicalizeContentFolderPath,
  dedupeCanonicalRegistryFolders,
  folderFromAssetPath,
  inventoryFromDiskEntries,
  isHiddenAssetRelPath,
  isProtectedDiskContentFolder,
  mergeDiskFoldersIntoRegistry,
  reconcileAssetFoldersFromPaths,
  remapAssetFilePath,
} from '../assets/assetDiskLayout.js';
import {
  listBuiltinPlayControllerEntries,
  playControllerRelPath,
} from '../assets/playControllerAssets.js';
import { applyFolderOp } from '../assets/contentFolders.js';

describe('assetDiskLayout', () => {
  it('hides system dirs and originals', () => {
    expect(isHiddenAssetRelPath('previews/x.png')).toBe(true);
    expect(isHiddenAssetRelPath('fixtures/a')).toBe(true);
    expect(isHiddenAssetRelPath('meshes/originals/m.fbx')).toBe(true);
    expect(isHiddenAssetRelPath('registry.json')).toBe(true);
    expect(isHiddenAssetRelPath('.bb-folder-op.json')).toBe(true);
    expect(isHiddenAssetRelPath('.bb-folder-op-trash-1-2')).toBe(true);
    expect(isHiddenAssetRelPath('.bb-line-producer-apply.json')).toBe(true);
    expect(isHiddenAssetRelPath('.bb-line-producer-last-apply.json')).toBe(true);
    expect(isHiddenAssetRelPath('fonts')).toBe(true);
    expect(isHiddenAssetRelPath('fonts/helvetiker_regular.typeface.json')).toBe(true);
    expect(isHiddenAssetRelPath('Controllers')).toBe(false);
    expect(isHiddenAssetRelPath('textures/tex_a.png')).toBe(false);
  });

  it('protects kind roots, fonts, and originals from disk wipe', () => {
    expect(isProtectedDiskContentFolder('textures')).toBe(true);
    expect(isProtectedDiskContentFolder('Textures')).toBe(true);
    expect(isProtectedDiskContentFolder('fonts')).toBe(true);
    expect(isProtectedDiskContentFolder('previews')).toBe(true);
    expect(isProtectedDiskContentFolder('meshes/originals')).toBe(true);
    expect(isProtectedDiskContentFolder('Textures/Walls')).toBe(false);
    expect(isProtectedDiskContentFolder('Props')).toBe(false);
  });

  it('derives folder from path and joins paths', () => {
    expect(folderFromAssetPath('Controllers/controller_firstPerson.json')).toBe('Controllers');
    expect(folderFromAssetPath('Characters/Textures/Foo/tex.png')).toBe('Characters/Textures/Foo');
    expect(folderFromAssetPath('textures/tex_abc.png')).toBe('Textures');
    expect(canonicalizeContentFolderPath('textures')).toBe('Textures');
    expect(canonicalizeContentFolderPath('meshes/Sub')).toBe('Meshes/Sub');
    expect(assetPathInFolder('Textures/Walls', 'tex_abc.png')).toBe('Textures/Walls/tex_abc.png');
  });

  it('dedupes lowercase kind roots against Title Case builtins', () => {
    const next = dedupeCanonicalRegistryFolders({
      folders: ['Textures', 'textures', 'Meshes', 'meshes', 'Characters'],
      folderMeta: { textures: { iconColor: '#fff' } },
      assets: [
        { id: 't1', kind: 'texture', folder: 'textures', path: 'textures/a.png' },
      ],
    });
    expect(next.folders.filter((f) => /^textures$/i.test(f))).toEqual(['Textures']);
    expect(next.folders.filter((f) => /^meshes$/i.test(f))).toEqual(['Meshes']);
    expect(next.assets[0].folder).toBe('Textures');
    expect(next.folderMeta.Textures).toEqual({ iconColor: '#fff' });
  });

  it('remaps asset file paths on folder rename', () => {
    expect(remapAssetFilePath(
      'Characters/Textures/Foo/tex.png',
      'Characters/Textures/Foo',
      'Characters/Textures/Bar',
    )).toBe('Characters/Textures/Bar/tex.png');
    expect(remapAssetFilePath('textures/tex.png', 'Textures', 'Materials')).toBe('textures/tex.png');
    // Kind root casing differs between disk (`textures/`) and browser (`Textures/`) paths.
    expect(remapAssetFilePath('textures/Walls/tex.png', 'Textures/Walls', 'Textures/Bricks'))
      .toBe('Textures/Bricks/tex.png');
  });

  it('builds inventory and merges disk folders', () => {
    const inv = inventoryFromDiskEntries([
      { relPath: 'Controllers', isDirectory: true },
      { relPath: 'Controllers/controller_firstPerson.json', isDirectory: false },
      { relPath: 'previews/x.png', isDirectory: false },
      { relPath: 'Characters/Textures', isDirectory: true },
    ]);
    expect(inv.folders).toContain('Controllers');
    expect(inv.folders).toContain('Characters');
    expect(inv.folders).toContain('Characters/Textures');
    expect(inv.folders).not.toContain('previews');
    expect(inv.files).toEqual(['Controllers/controller_firstPerson.json']);

    const merged = mergeDiskFoldersIntoRegistry(
      ['Textures'],
      inv.folders,
      [{ folder: 'Meshes', path: 'meshes/a.glb' }],
    );
    expect(merged).toContain('Textures');
    expect(merged).toContain('Controllers');
    expect(merged).toContain('Meshes');
  });

  it('reconciles asset.folder from path', () => {
    const next = reconcileAssetFoldersFromPaths([
      { id: 'a', folder: 'Textures', path: 'Characters/Textures/Foo/a.png' },
    ]);
    expect(next[0].folder).toBe('Characters/Textures/Foo');
  });

  it('controller builtins include Engine Content/Controllers disk paths', () => {
    const entries = listBuiltinPlayControllerEntries();
    expect(entries.every((e) => e.path === playControllerRelPath(e.meta.controllerId))).toBe(true);
    expect(entries[0].path.startsWith('Engine Content/Controllers/')).toBe(true);
  });

  it('canonicalizes kind buckets under Project/Engine Content', () => {
    expect(canonicalizeContentFolderPath('Project Content/textures/Walls'))
      .toBe('Project Content/Textures/Walls');
    expect(isProtectedDiskContentFolder('Project Content')).toBe(true);
    expect(isProtectedDiskContentFolder('Engine Content/Controllers')).toBe(true);
    expect(isProtectedDiskContentFolder('Project Content/Textures/Walls')).toBe(false);
  });

  it('folder rename remaps asset.path in applyFolderOp', () => {
    const result = applyFolderOp(
      {
        folders: ['Textures', 'Textures/Walls'],
        assets: [{
          id: 't1',
          kind: 'texture',
          name: 'T',
          folder: 'Textures/Walls',
          path: 'Textures/Walls/tex_1.png',
        }],
      },
      { type: 'rename', path: 'Textures/Walls', name: 'Surfaces' },
    );
    expect(result.ok).toBe(true);
    expect(result.registry.assets[0].folder).toBe('Textures/Surfaces');
    expect(result.registry.assets[0].path).toBe('Textures/Surfaces/tex_1.png');
  });
});
