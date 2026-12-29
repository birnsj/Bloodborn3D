// @vitest-environment jsdom
/**
 * The real AssetBrowserProvider, with only the file API and the WebGL thumbnail bakers faked.
 * The provider is assembled from several hooks (`editor/assets/browser/*`); these tests check the
 * assembled value still exposes everything the panels use and that the main operations reach the
 * file API and update the registry, selection and revision. Registry-refresh races are covered by
 * assetRegistryRefresh.test.js.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, createElement as h } from 'react';
import { createRoot } from 'react-dom/client';

vi.mock('../io/assetFileApi.js', async (importOriginal) => ({
  ...(await importOriginal()),
  fetchAssetRegistry: vi.fn(),
  fetchMaterialDefinition: vi.fn(),
  createMaterial: vi.fn(),
  duplicateBinaryAsset: vi.fn(),
  runAssetFolderOp: vi.fn(),
  createSkybox: vi.fn(),
}));
vi.mock('../editor/assets/meshThumbnailBake.js', () => ({
  enqueueMeshThumbnailBake: vi.fn(async () => null),
  enqueueMissingMeshThumbnails: vi.fn(async () => {}),
}));
vi.mock('../editor/assets/materialThumbnailBake.js', () => ({
  enqueueMaterialThumbnailBake: vi.fn(async () => null),
  enqueueMissingMaterialThumbnails: vi.fn(async () => {}),
}));
vi.mock('../editor/assets/prefabThumbnailBake.js', () => ({
  enqueuePrefabThumbnailBake: vi.fn(async () => null),
  enqueueMissingPrefabThumbnails: vi.fn(async () => {}),
}));

const api = await import('../io/assetFileApi.js');
const { clearSharedDefinitionCaches } = await import('../editor/assets/browser/useRegistryRefresh.js');
const { AssetBrowserProvider, useAssetBrowser } = await import('../editor/assets/AssetBrowserContext.jsx');
const { EditorDialogProvider } = await import('../ui/dialogs/EditorDialogContext.jsx');
const { EditorSettingsProvider } = await import('../editor/EditorSettingsContext.jsx');

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let value = null;
function Probe({ capture }) {
  capture(useAssetBrowser());
  return null;
}

let container;
let root;

const entry = (id, kind, extra = {}) => ({
  id,
  kind,
  name: id,
  path: `assets/${id}`,
  createdAt: 1,
  updatedAt: 5,
  folder: extra.folder,
  meta: extra.meta || {},
});

const baseRegistry = () => ({
  assets: [
    entry('tex_a', 'texture', { folder: 'Textures' }),
    entry('tex_b', 'texture', { folder: 'Textures' }),
    entry('mat_a', 'material', { folder: 'Materials' }),
  ],
});

async function flush() {
  await act(async () => { await new Promise((resolve) => setTimeout(resolve, 0)); });
}

async function mountProvider() {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => {
    root.render(h(
      EditorDialogProvider,
      null,
      h(EditorSettingsProvider, null, h(AssetBrowserProvider, null, h(Probe, { capture: (v) => { value = v; } }))),
    ));
  });
  await flush();
}

beforeEach(() => {
  vi.clearAllMocks();
  value = null;
  api.fetchAssetRegistry.mockResolvedValue(baseRegistry());
  api.fetchMaterialDefinition.mockResolvedValue({ id: 'mat_a', name: 'Mat A', updatedAt: 5 });
});

afterEach(() => {
  act(() => root?.unmount());
  container?.remove();
  root = null;
  container = null;
  clearSharedDefinitionCaches();
});

const EXPECTED_KEYS = [
  'folders', 'folderMeta', 'folderTree', 'mutateFolders',
  'materialLibrary', 'setMaterialLibraryLayout', 'textureLibrary', 'setTextureLibraryLayout',
  'registry', 'revision', 'assetsReady', 'materialDefs',
  'selectedAssetId', 'selectedAssetIds', 'selectedAsset', 'searchQuery', 'setSearchQuery',
  'selectAsset', 'selectAssetInList', 'clearSelection', 'queryAssets', 'beginAssetDrag', 'dragMime',
  'refreshRegistry', 'importTexture', 'replaceTexture', 'importMesh', 'importDerivedMeshGlb',
  'updateMeshMeta', 'updateTextureMeta', 'renameAssetDisplayName', 'duplicateAssetById',
  'getTextureAsset', 'createNewMaterial', 'duplicateMaterial', 'saveMaterialDefinition',
  'getMaterialDefinition', 'createNewLensflare', 'duplicateLensflare', 'saveLensflareDefinition',
  'getLensflareDefinition', 'createNewSkybox', 'duplicateSkybox', 'saveSkyboxDefinition',
  'getSkyboxDefinition', 'createNewController', 'duplicateController', 'saveControllerDefinition',
  'getControllerDefinition', 'getPrefabDefinition', 'getPrefabDefinitionSync', 'savePrefabDefinition',
  'prefabDefs', 'assetResolver', 'status', 'setStatus', 'notify',
];

describe('AssetBrowserProvider assembled from its hooks', () => {
  it('exposes every member the panels use, with the right kinds', async () => {
    await mountProvider();
    for (const key of EXPECTED_KEYS) expect(value, key).toHaveProperty(key);
    const nonFunctions = new Set([
      'folders', 'folderMeta', 'folderTree', 'materialLibrary', 'textureLibrary', 'registry', 'revision',
      'assetsReady', 'materialDefs', 'selectedAssetId', 'selectedAssetIds', 'selectedAsset', 'searchQuery', 'dragMime',
      'prefabDefs', 'assetResolver', 'status',
    ]);
    for (const key of EXPECTED_KEYS) {
      if (!nonFunctions.has(key)) expect(typeof value[key], key).toBe('function');
    }
    for (const key of [
      'getTextureUrl', 'getAudioUrl', 'getMeshUrl', 'getMaterialDefinition', 'getSkyboxDefinition',
      'getLensflareDefinition', 'getPrefabDefinitionSync',
    ]) {
      expect(typeof value.assetResolver[key], key).toBe('function');
    }
  });

  it('hands status and quiet notices to the status bar, even when repeated', async () => {
    const { subscribeAssetStatus } = await import('../editor/assets/assetStatusBridge.js');
    await mountProvider();
    const heard = vi.fn();
    const release = subscribeAssetStatus(heard);
    try {
      await act(async () => {
        value.setStatus('Could not place.');
        value.setStatus('Could not place.');
        value.notify('Saved prefab Box', { dialog: false });
      });
      expect(heard.mock.calls.map(([m]) => m)).toEqual(['Could not place.', 'Could not place.', 'Saved prefab Box']);
      expect(value.status).toBe('Saved prefab Box');
    } finally {
      release();
    }
  });

  it('loads the registry on mount, builds folders and fills material definitions', async () => {
    await mountProvider();
    expect(value.registry.assets.map((a) => a.id)).toEqual(expect.arrayContaining(['tex_a', 'tex_b', 'mat_a']));
    expect(value.folderTree.length).toBeGreaterThan(0);
    expect(value.materialDefs.mat_a?.name).toBe('Mat A');
    expect(value.revision).toBeGreaterThan(0);
    expect(value.assetsReady).toBe(true);
  });

  it('selection: select, range-select within a list, and clear', async () => {
    await mountProvider();
    await act(async () => { value.selectAsset('tex_a'); });
    expect(value.selectedAssetIds).toEqual(['tex_a']);
    expect(value.selectedAssetId).toBe('tex_a');
    expect(value.selectedAsset?.id).toBe('tex_a');
    await act(async () => {
      value.selectAssetInList('mat_a', ['tex_a', 'tex_b', 'mat_a'], { shiftKey: true });
    });
    expect(value.selectedAssetIds).toEqual(['tex_a', 'tex_b', 'mat_a']);
    expect(value.selectedAssetId).toBe('mat_a');
    await act(async () => { value.clearSelection(); });
    expect(value.selectedAssetIds).toEqual([]);
    expect(value.selectedAssetId).toBeNull();
  });

  it('queryAssets filters by folder and by the search text', async () => {
    await mountProvider();
    const folderOf = (id) => value.registry.assets.find((a) => a.id === id).folder;
    const ids = (folder) => value.queryAssets(folder).map((a) => a.id);
    expect(ids(folderOf('tex_a'))).toEqual(expect.arrayContaining(['tex_a', 'tex_b', 'mat_a']));
    expect(ids('Engine Content/Controllers')).toEqual([
      'controller_firstPerson', 'controller_thirdPerson', 'controller_isometric',
    ]);
    expect(ids('No Such Folder')).toEqual([]);
    await act(async () => { value.setSearchQuery('tex_b'); });
    expect(ids(folderOf('tex_a'))).toEqual(['tex_b']);
    expect(ids('Engine Content/Controllers')).toEqual([]);
  });

  it('resolvers: texture URL carries the version, mesh and unknown ids resolve to null', async () => {
    await mountProvider();
    expect(value.getTextureAsset('tex_a')?.url).toMatch(/v=5$/);
    expect(value.assetResolver.getTextureUrl('tex_a')).toMatch(/v=5$/);
    await act(async () => { value.selectAsset('tex_a'); });
    expect(value.selectedAsset?.url).toBe(value.assetResolver.getTextureUrl('tex_a'));
    expect(value.selectedAsset?.preview?.url).toBe(value.assetResolver.getTextureUrl('tex_a'));
    expect(value.assetResolver.getTextureUrl('mat_a')).toBeNull();
    expect(value.assetResolver.getMeshUrl('tex_a')).toBeNull();
    expect(value.assetResolver.getTextureUrl('nope')).toBeNull();
  });

  it('createNewMaterial calls the API, adds it to the registry and selects it', async () => {
    await mountProvider();
    const created = entry('mat_new', 'material', { folder: 'Materials' });
    api.createMaterial.mockResolvedValueOnce({
      asset: created,
      definition: { id: 'mat_new', name: 'Brick' },
      registry: { assets: [...baseRegistry().assets, created] },
    });
    const revisionBefore = value.revision;
    let result;
    await act(async () => { result = await value.createNewMaterial({ name: 'Brick' }); });
    expect(api.createMaterial).toHaveBeenCalledWith({ name: 'Brick' });
    expect(result.asset.id).toBe('mat_new');
    expect(value.registry.assets.map((a) => a.id)).toContain('mat_new');
    expect(value.selectedAssetId).toBe('mat_new');
    expect(value.materialDefs.mat_new?.name).toBe('Brick');
    expect(value.revision).toBeGreaterThan(revisionBefore);
  });

  it('createNewSkybox calls the API and selects the new skybox', async () => {
    await mountProvider();
    const created = entry('sky_new', 'skybox', { folder: 'Skyboxes', meta: { imageAssetId: null, skySceneLevel: null, parallaxScale: 0 } });
    api.createSkybox.mockResolvedValueOnce({
      asset: created,
      definition: { id: 'sky_new' },
      registry: { assets: [...baseRegistry().assets, created] },
    });
    await act(async () => { await value.createNewSkybox({ name: 'Dusk' }); });
    expect(api.createSkybox).toHaveBeenCalledWith({ name: 'Dusk' });
    expect(value.selectedAssetId).toBe('sky_new');
    expect(value.getSkyboxDefinition('sky_new')).toBeTruthy();
  });

  it('duplicateAssetById copies a texture through the API and selects the copy', async () => {
    await mountProvider();
    const copy = entry('tex_a_copy', 'texture', { folder: 'Textures' });
    api.duplicateBinaryAsset.mockResolvedValueOnce({
      asset: copy,
      registry: { assets: [...baseRegistry().assets, copy] },
    });
    await act(async () => { await value.duplicateAssetById('tex_a'); });
    expect(api.duplicateBinaryAsset).toHaveBeenCalledWith('tex_a');
    expect(value.selectedAssetId).toBe('tex_a_copy');
    await expect(value.duplicateAssetById('missing')).rejects.toThrow('Asset not found');
  });

  it('mutateFolders sends the operation and applies the folders the API returns', async () => {
    await mountProvider();
    api.runAssetFolderOp.mockResolvedValueOnce({
      path: 'Props',
      folders: ['Textures', 'Materials', 'Props'],
      assets: baseRegistry().assets,
    });
    await act(async () => { await value.mutateFolders({ type: 'create', parent: null, name: 'Props' }); });
    expect(api.runAssetFolderOp).toHaveBeenCalledWith({ type: 'create', parent: null, name: 'Props' });
    expect(value.folders).toContain('Props');
  });

  it('mutateFolders falls back to an in-memory change for a category when the API is unreachable', async () => {
    await mountProvider();
    api.runAssetFolderOp.mockRejectedValueOnce(new Error('Failed to fetch'));
    await act(async () => {
      await value.mutateFolders({ type: 'create', parent: null, name: 'Scenery', kind: 'category' });
    });
    expect(value.folders).toContain('Scenery');
  });

  it('the dragged payload carries the asset id and kind markers', async () => {
    await mountProvider();
    const data = {};
    const event = { dataTransfer: { setData: (k, v) => { data[k] = v; }, effectAllowed: '' } };
    value.beginAssetDrag(event, { id: 'tex_a', name: 'tex_a', type: 'texture', kind: 'texture', folder: 'Textures' });
    expect(JSON.parse(data[value.dragMime]).id).toBe('tex_a');
    expect(data['text/plain']).toBe('tex_a');
    expect(event.dataTransfer.effectAllowed).toBe('copyMove');
  });
});
