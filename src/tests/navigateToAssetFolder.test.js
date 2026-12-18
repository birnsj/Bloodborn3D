// @vitest-environment jsdom
/**
 * "Navigate to Asset Folder" right-click item: helpers, the menus that offer it, and the
 * listener that opens the Content Browser on the asset's folder.
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createElement } from 'react';
import { act } from 'react';
import { cleanupMounted, mount } from './helpers/reactTestUtils.js';
import {
  actorSourceAssetId,
  folderAncestorPaths,
  NAVIGATE_TO_ASSET_FOLDER_LABEL,
  requestRevealAssetFolder,
  resolveRevealTarget,
  REVEAL_ASSET_FOLDER_EVENT,
} from '../editor/assets/revealAssetFolder.js';
import { buildImageMenuItems } from '../editor/projectArt/projectArtMenus.js';
import { loadTreeCollapseState, saveTreeCollapseState } from '../ui/usePersistedCollapseSet.js';

const state = {
  registry: { assets: [{ id: 'mesh_a', kind: 'mesh', name: 'Rock', folder: 'Meshes/Props/Rocks' }] },
  selectAsset: vi.fn(),
  notify: vi.fn(),
  layout: { workspace: 'level' },
  patch: vi.fn(),
  setWorkspace: vi.fn(async () => {}),
  ensurePanel: vi.fn(),
};

vi.mock('../editor/assets/AssetBrowserContext.jsx', () => ({
  useAssetBrowser: () => ({
    registry: state.registry,
    selectAsset: state.selectAsset,
    notify: state.notify,
  }),
}));

vi.mock('../editor/layout/LayoutContext.jsx', () => ({
  useLayout: () => ({
    layout: state.layout,
    patch: state.patch,
    setWorkspace: state.setWorkspace,
    ensurePanel: state.ensurePanel,
  }),
}));

const { AssetFolderRevealListener } = await import('../editor/assets/AssetFolderRevealListener.jsx');

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const readSrc = (rel) => readFileSync(join(root, rel), 'utf8');

const actorWith = ({ meshAssetId = null, prefabId = null } = {}) => ({
  getComponent: (type) => (type === 'StaticMesh' && meshAssetId ? { assetId: meshAssetId } : null),
  prefab: prefabId ? { prefabId } : null,
});

describe('navigate to asset folder helpers', () => {
  it('finds the source asset of a placed actor (mesh first, then prefab)', () => {
    expect(actorSourceAssetId(actorWith({ meshAssetId: 'mesh_a' }))).toBe('mesh_a');
    expect(actorSourceAssetId(actorWith({ prefabId: 'prefab_b' }))).toBe('prefab_b');
    expect(actorSourceAssetId(actorWith({ meshAssetId: 'mesh_a', prefabId: 'prefab_b' }))).toBe('mesh_a');
    expect(actorSourceAssetId(actorWith())).toBeNull();
    expect(actorSourceAssetId(null)).toBeNull();
  });

  it('lists parent folders outermost first, without the folder itself', () => {
    expect(folderAncestorPaths('A/B/C')).toEqual(['A', 'A/B']);
    expect(folderAncestorPaths('A')).toEqual([]);
    expect(folderAncestorPaths('')).toEqual([]);
  });

  it('resolves an asset to its folder, or null when unknown', () => {
    expect(resolveRevealTarget(state.registry, 'mesh_a')).toEqual({ assetId: 'mesh_a', folder: 'Meshes/Props/Rocks' });
    expect(resolveRevealTarget(state.registry, 'missing')).toBeNull();
  });

  it('dispatches the reveal event with the asset id, and ignores an empty id', () => {
    const seen = [];
    const on = (e) => seen.push(e.detail.assetId);
    window.addEventListener(REVEAL_ASSET_FOLDER_EVENT, on);
    requestRevealAssetFolder('mesh_a');
    requestRevealAssetFolder('');
    window.removeEventListener(REVEAL_ASSET_FOLDER_EVENT, on);
    expect(seen).toEqual(['mesh_a']);
  });
});

describe('Project Art image menu', () => {
  const find = (items) => items.find((i) => i.id === 'navigate-folder');

  it('offers Navigate to Asset Folder for one local image', () => {
    const run = vi.fn();
    const item = find(buildImageMenuItems({ item: { id: 'i1' }, multiCount: 1, run }));
    expect(item.label).toBe(NAVIGATE_TO_ASSET_FOLDER_LABEL);
    expect(item.disabled).toBe(false);
    item.onSelect();
    expect(run).toHaveBeenCalledWith('navigate-folder');
  });

  it('is disabled for several images and for read-only Google Drive images', () => {
    expect(find(buildImageMenuItems({ item: { id: 'i1' }, multiCount: 3, run: () => {} })).disabled).toBe(true);
    expect(find(buildImageMenuItems({ item: { id: 'i1', source: 'gdrive' }, multiCount: 1, run: () => {} })).disabled).toBe(true);
  });
});

describe('menus that offer it', () => {
  it('Asset Viewer, Outliner and viewport menus use the shared item', () => {
    for (const rel of [
      'editor/layout/AssetViewer.jsx',
      'editor/layout/SceneOutliner.jsx',
      'editor/viewport/viewportContextMenu.js',
    ]) {
      const src = readSrc(rel);
      expect(src, rel).toContain('NAVIGATE_TO_ASSET_FOLDER_LABEL');
      expect(src, rel).toContain('requestRevealAssetFolder');
    }
    expect(readSrc('editor/layout/SceneOutliner.jsx')).toContain('actorSourceAssetId');
    expect(readSrc('editor/viewport/viewportContextMenu.js')).toContain('actorSourceAssetId');
  });

  it('the listener is mounted for the whole editor shell', () => {
    expect(readSrc('editor/layout/EditorShell.jsx')).toContain('<AssetFolderRevealListener />');
  });
});

describe('AssetFolderRevealListener', () => {
  beforeEach(() => {
    state.selectAsset.mockClear();
    state.notify.mockClear();
    state.patch.mockClear();
    state.setWorkspace.mockClear();
    state.ensurePanel.mockClear();
    state.layout = { workspace: 'level' };
    localStorage.clear();
  });

  afterEach(async () => {
    await cleanupMounted();
  });

  const reveal = async (assetId) => {
    await act(async () => { requestRevealAssetFolder(assetId); });
  };

  it('opens the asset folder, shows the panels, selects the asset and opens parent folders', async () => {
    saveTreeCollapseState('contentBrowser', new Set(['Meshes', 'Meshes/Props', 'Textures']), true);
    await mount(createElement(AssetFolderRevealListener));
    await reveal('mesh_a');

    expect(state.patch).toHaveBeenCalledWith({ contentFolder: 'Meshes/Props/Rocks' });
    expect(state.ensurePanel).toHaveBeenCalledWith('content');
    expect(state.ensurePanel).toHaveBeenCalledWith('assetViewer');
    expect(state.selectAsset).toHaveBeenCalledWith('mesh_a');
    expect(state.setWorkspace).not.toHaveBeenCalled();
    const saved = loadTreeCollapseState('contentBrowser');
    expect([...saved.collapsed]).toEqual(['Textures']);
    expect(saved.allCollapsed).toBe(true);
  });

  it('switches to the Level workspace first when another workspace is open', async () => {
    state.layout = { workspace: 'characters' };
    await mount(createElement(AssetFolderRevealListener));
    await reveal('mesh_a');
    expect(state.setWorkspace).toHaveBeenCalledWith('level');
    expect(state.patch).toHaveBeenCalledWith({ contentFolder: 'Meshes/Props/Rocks' });
  });

  it('tells the user instead of navigating when the asset is not in the registry', async () => {
    await mount(createElement(AssetFolderRevealListener));
    await reveal('missing');
    expect(state.notify).toHaveBeenCalled();
    expect(state.patch).not.toHaveBeenCalled();
    expect(state.selectAsset).not.toHaveBeenCalled();
  });
});
