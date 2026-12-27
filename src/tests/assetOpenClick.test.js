import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { assetEditorFor, isSelectionClick } from '../editor/assets/assetOpen.js';

const read = (rel) => fs.readFileSync(new URL(rel, import.meta.url), 'utf8');

describe('Asset Viewer click: which gestures multi-select', () => {
  it('Shift, Ctrl, Cmd and Alt are multi-select; a plain click is not', () => {
    expect(isSelectionClick({})).toBe(false);
    expect(isSelectionClick({ shiftKey: false, ctrlKey: false, metaKey: false, altKey: false })).toBe(false);
    expect(isSelectionClick({ shiftKey: true })).toBe(true);
    expect(isSelectionClick({ ctrlKey: true })).toBe(true);
    expect(isSelectionClick({ metaKey: true })).toBe(true);
    expect(isSelectionClick({ altKey: true })).toBe(true);
    expect(isSelectionClick(null)).toBe(false);
  });
});

describe('Asset Viewer click: which editor a double-click opens', () => {
  it('a picture texture opens Edit Image', () => {
    expect(assetEditorFor({ kind: 'texture', path: 'Textures/a.png', name: 'a' })).toBe('image');
    expect(assetEditorFor({ type: 'texture', path: 'Textures/b.JPG', name: 'b' })).toBe('image');
  });

  it('a texture the browser cannot decode keeps the Texture Editor (via the viewer\'s own rules)', () => {
    expect(assetEditorFor({ kind: 'texture', path: 'Textures/a.ktx2', name: 'a' })).toBe('preview');
    expect(assetEditorFor({ kind: 'texture', path: 'Textures/a.hdr', name: 'a' })).toBe('preview');
  });

  it('a video opens the Video Editor', () => {
    expect(assetEditorFor({ kind: 'video', path: 'Videos/a.mp4' })).toBe('video');
    expect(assetEditorFor({ type: 'video', path: 'Videos/a.mp4' })).toBe('video');
  });

  it('a skeletal mesh opens Avatars', () => {
    expect(assetEditorFor({
      kind: 'mesh',
      id: 'mesh_hero',
      name: 'Hero',
      tags: ['rigged'],
      meta: { hasSkinned: true },
    })).toBe('characters');
    expect(assetEditorFor({
      type: 'mesh',
      id: 'mesh_rig',
      name: 'Rig',
      meta: { meshyResource: 'rigging' },
    })).toBe('characters');
  });

  it('everything else goes through the viewer\'s own open rules', () => {
    for (const kind of ['timeline', 'material', 'skybox', 'mesh', 'prefab', 'level', 'sound']) {
      expect(assetEditorFor({ kind, name: kind })).toBe('preview');
    }
    expect(assetEditorFor(null)).toBe('preview');
  });
});

describe('Asset Viewer click: wiring', () => {
  const viewer = read('../editor/layout/AssetViewer.jsx');

  it('single click selects; double-click opens the editor', () => {
    expect(viewer).toMatch(/onClick=\{\(e\) => onAssetClick\(asset, e\)\}/);
    expect(viewer).toMatch(/onDoubleClick=\{\(\) => onAssetDoubleClick\(asset\)\}/);
    expect(viewer).toMatch(/const onAssetClick = \(asset, event\) => \{\s*focusAssetInDetails/);
    expect(viewer).toMatch(/const onAssetDoubleClick = \(asset\) => \{\s*openInEditor\(asset\)/);
  });

  it('keeps every other way into each editor', () => {
    expect(viewer).toContain("asset?.type === 'timeline'");
    expect(viewer).toContain('openSkyboxEditor(asset.id)');
    expect(viewer).toContain('openLensflareEditor(asset.id)');
    expect(viewer).toContain('levelActions.open(asset)');
    expect(viewer).toContain("id: 'preview'");
    expect(viewer).toContain('openSkeletalMeshInAvatars');
    expect(viewer).toContain("assetEditorFor(asset) === 'characters'");
    expect(viewer).toContain('...imageAssetMenuItems(asset,');
  });

  it('folder tiles still open on double-click', () => {
    expect(viewer).toContain('onDoubleClick={() => openSubfolder(sub.path)}');
  });
});
