import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CONTENT_FOLDER_DRAG } from '../editor/assets/assetFolderDrop.js';
import { listChildFolders } from '../editor/assets/assetViewerFolders.js';

const folders = [
  'Project Content',
  'Textures',
  'Characters',
  'Characters/Textures',
  'Characters/Textures/P-test',
  'Characters/Textures/Hero',
  'Characters/Models',
  'Meshes',
];
const folderMeta = { 'Project Content': { kind: 'category' } };
const assets = [
  { id: 'a', folder: 'Characters/Textures/P-test' },
  { id: 'b', folder: 'Characters/Textures/P-test' },
  { id: 'c', folder: 'Characters/Textures/Hero' },
  { id: 'd', folder: 'Characters/Models' },
  { id: 'e', folder: 'Textures' },
];

describe('Asset Viewer sub-folders', () => {
  it('lists only direct children, in registry order', () => {
    const kids = listChildFolders(folders, 'Characters', folderMeta, assets);
    expect(kids.map((k) => k.path)).toEqual(['Characters/Textures', 'Characters/Models']);
    expect(kids.map((k) => k.name)).toEqual(['Textures', 'Models']);
  });

  it('counts everything inside each sub-folder, including nested folders', () => {
    const kids = listChildFolders(folders, 'Characters', folderMeta, assets);
    expect(kids.find((k) => k.name === 'Textures').count).toBe(3);
    expect(kids.find((k) => k.name === 'Models').count).toBe(1);
  });

  it('shows nothing for a folder with no children or a category header', () => {
    expect(listChildFolders(folders, 'Meshes', folderMeta, assets)).toEqual([]);
    expect(listChildFolders(folders, 'Project Content', folderMeta, assets)).toEqual([]);
    expect(listChildFolders(folders, '', folderMeta, assets)).toEqual([]);
  });

  it('filters by folder name with the search text and ignores duplicates', () => {
    const kids = listChildFolders([...folders, 'Characters/Models'], 'Characters/Textures', folderMeta, assets, 'her');
    expect(kids.map((k) => k.name)).toEqual(['Hero']);
    const all = listChildFolders([...folders, 'Characters/Models'], 'Characters', folderMeta, assets);
    expect(all.filter((k) => k.name === 'Models')).toHaveLength(1);
  });

  it('is wired into the Asset Viewer: tiles first, double-click opens the folder', () => {
    const viewer = readFileSync(new URL('../editor/layout/AssetViewer.jsx', import.meta.url), 'utf8');
    expect(viewer).toContain('listChildFolders(');
    expect(viewer).toContain('bb-asset-tile--folder');
    expect(viewer).toContain('onDoubleClick={() => openSubfolder(sub.path)}');
    expect(viewer).toContain('patch({ contentFolder: path })');
    // Folders render before assets and keep the list from showing "empty" when only folders exist.
    expect(viewer.indexOf('subfolders.map(')).toBeLessThan(viewer.indexOf('assets.map((asset)'));
    expect(viewer).toContain('assets.length === 0 && subfolders.length === 0');
  });

  it('folder tiles drag with the same payload the Content Browser folder rows use', () => {
    const viewer = readFileSync(new URL('../editor/layout/AssetViewer.jsx', import.meta.url), 'utf8');
    const browser = readFileSync(new URL('../editor/layout/ContentBrowser.jsx', import.meta.url), 'utf8');
    const tile = viewer.slice(viewer.indexOf('bb-asset-tile--folder'), viewer.indexOf('assets.map((asset)'));
    expect(tile).toContain('draggable');
    expect(tile).toContain('e.dataTransfer.setData(CONTENT_FOLDER_DRAG, sub.path)');
    // text/plain would make the viewport treat the folder path as an asset id.
    expect(tile).not.toMatch(/setData\(\s*['"]text\/plain['"]/);
    // One shared constant, so the tree's drop targets recognise tile drags.
    expect(CONTENT_FOLDER_DRAG).toBe('application/x-bloodbound-content-folder');
    expect(browser).toContain('CONTENT_FOLDER_DRAG as FOLDER_DRAG');
    expect(browser).not.toContain("const FOLDER_DRAG = '");
  });
});
