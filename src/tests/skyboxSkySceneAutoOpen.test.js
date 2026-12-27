// @vitest-environment jsdom
/**
 * Sky Works opens the owned sky map inside Sky Works, so Preview is already the
 * sky-scene editor before a mesh is dropped. Done editing stays out until the
 * skybox changes or Sky Works is opened again. The Level world is not swapped.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, createElement as h } from 'react';
import { createRoot } from 'react-dom/client';
import { createSkyboxDefinition, skyboxRegistryMeta } from '../skybox/SkyboxDefinition.js';
import { normalizeAssetEntry } from '../assets/AssetRegistry.js';

const state = {
  registry: null,
  world: { name: 'Test Room' },
  mode: 'edit',
  mapDirty: false,
  confirm: async () => true,
};

// The real session, with a switch to mark the sky map as having unsaved edits.
vi.mock('../editor/ownedMap/useOwnedMapSession.js', async (importOriginal) => {
  const real = await importOriginal();
  return {
    ...real,
    useOwnedMapSession: (options) => {
      const map = real.useOwnedMapSession(options);
      return state.mapDirty ? { ...map, dirty: true } : map;
    },
  };
});

vi.mock('../io/skySceneFileApi.js', () => ({
  skySceneExists: vi.fn(async () => true),
  loadSkySceneFile: vi.fn(async (name) => ({ schemaVersion: 2, name, actors: [] })),
  saveSkySceneFile: vi.fn(async () => ({ ok: true })),
}));

vi.mock('../editor/EditorContext.jsx', () => ({
  useEditor: () => ({
    world: state.world,
    mode: state.mode,
    placeEnvironment: null,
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
    getPrefabDefinition: async () => null,
    setStatus: () => {},
  }),
}));

vi.mock('../ui/dialogs/EditorDialogContext.jsx', () => ({
  useEditorDialogs: () => ({ confirm: (...args) => state.confirm(...args), prompt: async () => null }),
}));

vi.mock('../editor/skybox/SkyboxPreviewCanvas.jsx', () => ({
  SkyboxPreviewCanvas: () => null,
}));

vi.mock('../editor/skybox/SkySceneWorkspacePreview.jsx', () => ({
  SkySceneWorkspacePreview: () => null,
}));

vi.mock('../editor/skybox/SkyboxToolBar.jsx', () => ({
  SkyboxToolBar: () => null,
}));

const { SkyboxWorkspace } = await import('../editor/skybox/SkyboxWorkspace.jsx');
const { setSkyboxEditorAssetId } = await import('../editor/skybox/skyboxEditorSession.js');
const { loadSkySceneFile } = await import('../io/skySceneFileApi.js');
const { isSkyWorksMapEditing } = await import('../editor/ownedMap/skyWorksMapEditingStore.js');
const { installAssetClosePrompt, resetAssetCloseGuardsForTests } = await import('../editor/persistence/assetCloseGuard.js');

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

function registryWith(...defs) {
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

async function mount() {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => {
    root.render(h(SkyboxWorkspace));
  });
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
  });
}

beforeEach(() => {
  state.world = { name: 'Test Room' };
  state.mode = 'edit';
  state.mapDirty = false;
  state.confirm = async () => true;
  loadSkySceneFile.mockClear();
  setSkyboxEditorAssetId('sky_linked');
});

afterEach(() => {
  act(() => { root?.unmount(); });
  container?.remove();
  root = null;
  container = null;
  setSkyboxEditorAssetId(null);
  resetAssetCloseGuardsForTests();
});

function linkedSky(extra = {}) {
  return createSkyboxDefinition({
    id: 'sky_linked', name: 'Linked Sky', skySceneLevel: 'sky_linked-scene', updatedAt: 1, ...extra,
  });
}

function doneButton() {
  return [...container.querySelectorAll('button')].find((b) => b.getAttribute('aria-label') === 'Done editing');
}

describe('Sky Works unsaved sky scene', () => {
  it('asks before Done editing closes a sky map with unsaved edits', async () => {
    state.mapDirty = true;
    state.confirm = vi.fn(async () => false);
    state.registry = registryWith(linkedSky());
    await mount();
    await act(async () => { doneButton().click(); });
    expect(state.confirm).toHaveBeenCalledTimes(1);
    expect(isSkyWorksMapEditing()).toBe(true);
    state.confirm = vi.fn(async () => true);
    await act(async () => { root.render(h(SkyboxWorkspace)); });
    await act(async () => { doneButton().click(); });
    expect(isSkyWorksMapEditing()).toBe(false);
  });

  it('keeps the sky map open when a skybox change is cancelled, and closes it on Don\'t Save', async () => {
    state.mapDirty = true;
    state.registry = registryWith(linkedSky(), createSkyboxDefinition({ id: 'sky_plain', name: 'Plain Sky', updatedAt: 1 }));
    await mount();
    const prompt = vi.fn(async () => 'cancel');
    installAssetClosePrompt(prompt);
    await act(async () => { await setSkyboxEditorAssetId('sky_plain'); });
    expect(prompt).toHaveBeenCalledTimes(1);
    expect(isSkyWorksMapEditing()).toBe(true);
    installAssetClosePrompt(async () => 'discard');
    await act(async () => { await setSkyboxEditorAssetId('sky_plain'); });
    expect(isSkyWorksMapEditing()).toBe(false);
  });
});

describe('Sky Works owned sky map auto open', () => {
  it('opens the owned sky map inside Sky Works without swapping the Level world', async () => {
    state.registry = registryWith(createSkyboxDefinition({
      id: 'sky_linked',
      name: 'Linked Sky',
      skySceneLevel: 'sky_linked-scene',
      updatedAt: 1,
    }));
    await mount();
    expect(loadSkySceneFile).toHaveBeenCalledWith('sky_linked-scene');
    expect(isSkyWorksMapEditing()).toBe(true);
    expect(state.world.name).toBe('Test Room');
    const done = [...container.querySelectorAll('button')].find((b) => b.getAttribute('aria-label') === 'Done editing');
    expect(done).toBeTruthy();
  });

  it('leaves a skybox with no sky scene on the look preview', async () => {
    state.registry = registryWith(createSkyboxDefinition({
      id: 'sky_linked',
      name: 'Look Sky',
      updatedAt: 1,
    }));
    await mount();
    expect(loadSkySceneFile).not.toHaveBeenCalled();
    expect(isSkyWorksMapEditing()).toBe(false);
  });

  it('does not restart the sky map after Done editing', async () => {
    state.registry = registryWith(createSkyboxDefinition({
      id: 'sky_linked',
      name: 'Linked Sky',
      skySceneLevel: 'sky_linked-scene',
      updatedAt: 1,
    }));
    await mount();
    expect(loadSkySceneFile).toHaveBeenCalledTimes(1);
    const done = [...container.querySelectorAll('button')].find((b) => b.getAttribute('aria-label') === 'Done editing');
    await act(async () => { done.click(); });
    expect(isSkyWorksMapEditing()).toBe(false);
    await act(async () => {
      root.render(h(SkyboxWorkspace));
      await Promise.resolve();
    });
    expect(loadSkySceneFile).toHaveBeenCalledTimes(1);
  });

  it('closing Sky Works clears the sky-map editing flag', async () => {
    state.registry = registryWith(createSkyboxDefinition({
      id: 'sky_linked',
      name: 'Linked Sky',
      skySceneLevel: 'sky_linked-scene',
      updatedAt: 1,
    }));
    await mount();
    expect(isSkyWorksMapEditing()).toBe(true);
    await act(async () => { root.unmount(); });
    root = null;
    expect(isSkyWorksMapEditing()).toBe(false);
  });
});
