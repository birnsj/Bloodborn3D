// @vitest-environment jsdom
/**
 * A sky scene already linked on the Skybox is not labeled "(unsaved)" before the
 * saved-scene list has loaded. After the list loads, a scene on disk stays unlabeled.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, createElement as h } from 'react';
import { createRoot } from 'react-dom/client';
import { createSkyboxDefinition, skyboxRegistryMeta } from '../skybox/SkyboxDefinition.js';
import { normalizeAssetEntry } from '../assets/AssetRegistry.js';

const state = { registry: null };

vi.mock('../io/skySceneFileApi.js', () => ({
  listSkyScenes: vi.fn(async () => [{ name: 'sky_draft-scene' }]),
  skySceneExists: vi.fn(async () => true),
  loadSkySceneFile: vi.fn(async () => ({ schemaVersion: 2, name: 'sky_draft-scene', actors: [] })),
  saveSkySceneFile: vi.fn(async () => ({ ok: true })),
}));

vi.mock('../editor/EditorContext.jsx', () => ({
  useEditor: () => ({
    world: { name: 'Test Room' },
    mode: 'edit',
    placeEnvironment: null,
    placeMeshAsset: () => null,
    placePrefabAsset: async () => null,
    isSkyScene: false,
    beginSkySceneSession: async () => null,
    endSkySceneSession: async () => null,
    saveLevel: async () => 'sky_draft-scene',
    saveSkySceneAs: async () => null,
    levelName: null,
    isDirty: false,
    runtimeRef: { current: null },
  }),
}));

vi.mock('../editor/layout/LayoutContext.jsx', () => ({
  useLayout: () => ({ setWorkspaceLeaveGuard: () => {} }),
}));

vi.mock('../editor/assets/useAssetReferences.js', () => ({
  useAssetReferences: () => ({ confirmDelete: async () => true, findReferences: async () => {}, referencesMenuItem: () => null }),
}));

vi.mock('../editor/assets/AssetBrowserContext.jsx', () => ({
  useAssetBrowser: () => ({
    registry: state.registry,
    selectAsset: () => {},
    createNewSkybox: async () => {},
    duplicateSkybox: async () => {},
    saveSkyboxDefinition: async () => ({}),
    setStatus: () => {},
  }),
}));

vi.mock('../ui/dialogs/EditorDialogContext.jsx', () => ({
  useEditorDialogs: () => ({ confirm: async () => true, prompt: async () => null }),
}));

vi.mock('../editor/skybox/SkyboxPreviewCanvas.jsx', () => ({ SkyboxPreviewCanvas: () => null }));
vi.mock('../editor/skybox/SkySceneWorkspacePreview.jsx', () => ({ SkySceneWorkspacePreview: () => null }));
vi.mock('../editor/skybox/SkyboxToolBar.jsx', () => ({ SkyboxToolBar: () => null }));

const { SkyboxWorkspace } = await import('../editor/skybox/SkyboxWorkspace.jsx');
const { setSkyboxEditorAssetId } = await import('../editor/skybox/skyboxEditorSession.js');
const { listSkyScenes } = await import('../io/skySceneFileApi.js');

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const draftDef = createSkyboxDefinition({
  id: 'sky_draft',
  name: 'Draft Sky',
  skySceneLevel: 'sky_draft-scene',
  updatedAt: 100,
});

function registryWith(defs) {
  return {
    schemaVersion: 1,
    folders: [],
    assets: defs.map((def) => normalizeAssetEntry({
      id: def.id,
      kind: 'skybox',
      name: def.name,
      path: `skyboxes/${def.id}.json`,
      updatedAt: def.updatedAt,
      meta: skyboxRegistryMeta(def),
    })),
  };
}

let container;
let root;

beforeEach(() => {
  state.registry = registryWith([draftDef]);
  setSkyboxEditorAssetId('sky_draft');
  listSkyScenes.mockClear();
  vi.stubGlobal('requestAnimationFrame', () => 1);
  vi.stubGlobal('cancelAnimationFrame', () => {});
});

afterEach(async () => {
  await act(async () => { root?.unmount(); });
  container?.remove();
  vi.unstubAllGlobals();
});

describe('Skybox sky scene list', () => {
  it('does not label a saved sky scene unsaved before the list loads', async () => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    await act(async () => { root.render(h(SkyboxWorkspace)); });
    await act(async () => { await Promise.resolve(); });

    expect(container.textContent).toContain('Owned sky map: sky_draft-scene');
    expect(container.textContent).not.toContain('(unsaved)');
    expect(container.querySelector('select.bb-select')).toBeTruthy();
  });
});
