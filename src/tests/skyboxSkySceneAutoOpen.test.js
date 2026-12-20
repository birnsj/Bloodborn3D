// @vitest-environment jsdom
/**
 * Sky Works opens the linked sky scene as soon as that skybox is showing, so Preview
 * is already the sky-scene editor before a mesh is dropped. Done editing stays out
 * until the skybox changes or Sky Works is opened again.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, createElement as h } from 'react';
import { createRoot } from 'react-dom/client';
import { createSkyboxDefinition, skyboxRegistryMeta } from '../skybox/SkyboxDefinition.js';
import { normalizeAssetEntry } from '../assets/AssetRegistry.js';

const state = {
  registry: null,
  world: { name: 'Test Room' },
  isSkyScene: false,
  mode: 'edit',
  beginSkySceneSession: null,
  endSkySceneSession: null,
};

vi.mock('../editor/EditorContext.jsx', () => ({
  useEditor: () => ({
    world: state.world,
    mode: state.mode,
    placeEnvironment: null,
    placeMeshAsset: () => null,
    placePrefabAsset: async () => null,
    isSkyScene: state.isSkyScene,
    beginSkySceneSession: (...args) => state.beginSkySceneSession(...args),
    endSkySceneSession: (...args) => state.endSkySceneSession(...args),
    saveLevel: async () => {},
    saveSkySceneAs: async () => null,
    levelName: null,
    isDirty: false,
    runtimeRef: { current: null },
  }),
}));

vi.mock('../editor/layout/LayoutContext.jsx', () => ({
  useLayout: () => ({ setWorkspaceLeaveGuard: () => {} }),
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
  });
}

async function rerender() {
  await act(async () => {
    root.render(h(SkyboxWorkspace));
  });
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
}

beforeEach(() => {
  state.world = { name: 'Test Room' };
  state.isSkyScene = false;
  state.mode = 'edit';
  state.beginSkySceneSession = vi.fn(async () => ({ name: 'sky' }));
  state.endSkySceneSession = vi.fn(async () => true);
  setSkyboxEditorAssetId('sky_linked');
});

afterEach(() => {
  act(() => { root?.unmount(); });
  container?.remove();
  root = null;
  container = null;
  setSkyboxEditorAssetId(null);
});

describe('Sky Works sky scene auto open', () => {
  it('starts the linked sky scene when the skybox is shown', async () => {
    state.registry = registryWith(createSkyboxDefinition({
      id: 'sky_linked',
      name: 'Linked Sky',
      skySceneLevel: 'linked-scene',
      updatedAt: 1,
    }));
    await mount();
    expect(state.beginSkySceneSession).toHaveBeenCalledTimes(1);
    expect(state.beginSkySceneSession.mock.calls[0][0]).toMatchObject({
      sceneName: 'linked-scene',
      createIfMissing: false,
    });
  });

  it('waits for the open level before starting the linked sky scene', async () => {
    state.world = null;
    state.registry = registryWith(createSkyboxDefinition({
      id: 'sky_linked',
      name: 'Linked Sky',
      skySceneLevel: 'linked-scene',
      updatedAt: 1,
    }));
    await mount();
    expect(state.beginSkySceneSession).not.toHaveBeenCalled();
    state.world = { name: 'Test Room' };
    await rerender();
    expect(state.beginSkySceneSession).toHaveBeenCalledTimes(1);
  });

  it('leaves a skybox with no sky scene on the look preview', async () => {
    state.registry = registryWith(createSkyboxDefinition({
      id: 'sky_linked',
      name: 'Look Sky',
      updatedAt: 1,
    }));
    await mount();
    expect(state.beginSkySceneSession).not.toHaveBeenCalled();
  });

  it('does not restart the sky scene after Done editing', async () => {
    state.registry = registryWith(createSkyboxDefinition({
      id: 'sky_linked',
      name: 'Linked Sky',
      skySceneLevel: 'linked-scene',
      updatedAt: 1,
    }));
    await mount();
    expect(state.beginSkySceneSession).toHaveBeenCalledTimes(1);

    state.isSkyScene = true;
    await rerender();
    const done = [...container.querySelectorAll('button')].find((b) => b.textContent === 'Done editing');
    expect(done).toBeTruthy();
    await act(async () => { done.click(); });
    expect(state.endSkySceneSession).toHaveBeenCalledTimes(1);

    state.isSkyScene = false;
    await rerender();
    expect(state.beginSkySceneSession).toHaveBeenCalledTimes(1);
  });

  it('closing Sky Works ends the open sky scene', async () => {
    state.registry = registryWith(createSkyboxDefinition({
      id: 'sky_linked',
      name: 'Linked Sky',
      skySceneLevel: 'linked-scene',
      updatedAt: 1,
    }));
    await mount();
    state.isSkyScene = true;
    await rerender();
    expect(state.endSkySceneSession).not.toHaveBeenCalled();

    await act(async () => { root.unmount(); });
    root = null;
    expect(state.endSkySceneSession).toHaveBeenCalledTimes(1);
  });

  it('closing Sky Works with no sky scene open leaves the level alone', async () => {
    state.registry = registryWith(createSkyboxDefinition({
      id: 'sky_linked',
      name: 'Look Sky',
      updatedAt: 1,
    }));
    await mount();
    await act(async () => { root.unmount(); });
    root = null;
    expect(state.endSkySceneSession).not.toHaveBeenCalled();
  });

  it('ends a sky scene that finishes loading after Sky Works closed', async () => {
    let finish;
    state.beginSkySceneSession = vi.fn(() => new Promise((resolve) => { finish = resolve; }));
    state.registry = registryWith(createSkyboxDefinition({
      id: 'sky_linked',
      name: 'Linked Sky',
      skySceneLevel: 'linked-scene',
      updatedAt: 1,
    }));
    await mount();
    expect(state.beginSkySceneSession).toHaveBeenCalledTimes(1);
    await act(async () => { root.unmount(); });
    root = null;
    expect(state.endSkySceneSession).not.toHaveBeenCalled();

    await act(async () => { finish({ name: 'sky' }); });
    expect(state.endSkySceneSession).toHaveBeenCalledTimes(1);
  });
});
