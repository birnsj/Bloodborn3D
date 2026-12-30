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
import { ASSET_DRAG_MIME } from '../assets/assetCatalog.js';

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
      state.session = map.session;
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

vi.mock('../editor/skybox/SkySceneWorkspacePreview.jsx', async () => {
  const { createElement, useEffect } = await import('react');
  return {
    SkySceneWorkspacePreview: ({ apiRef }) => {
      useEffect(() => {
        if (!apiRef || !state.pose) return undefined;
        apiRef.current = { resolvePoseFromEvent: () => ({ valid: true, position: state.pose, rotation: { x: 0, y: 0, z: 0 } }) };
        return () => { apiRef.current = null; };
      }, [apiRef]);
      return createElement('div', { 'data-testid': 'sky-scene-viewport', tabIndex: 0 });
    },
  };
});

vi.mock('../ui/contextMenu/EditorContextMenu.jsx', async (importOriginal) => ({
  ...(await importOriginal()),
  useEditorContextMenu: () => ({ openFromEvent: () => {} }),
}));

vi.mock('../editor/skybox/SkyboxToolBar.jsx', () => ({
  SkyboxToolBar: () => null,
}));

const { SkyboxWorkspace } = await import('../editor/skybox/SkyboxWorkspace.jsx');
const { setSkyboxEditorAssetId } = await import('../editor/skybox/skyboxEditorSession.js');
const { loadSkySceneFile, skySceneExists } = await import('../io/skySceneFileApi.js');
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
  state.pose = null;
  state.confirm = async () => true;
  loadSkySceneFile.mockClear();
  skySceneExists.mockReset();
  skySceneExists.mockResolvedValue(true);
  loadSkySceneFile.mockReset();
  loadSkySceneFile.mockImplementation(async (name) => ({ schemaVersion: 2, name, actors: [] }));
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

function isSkyMapOpen() {
  return Boolean(container.querySelector('[data-testid="sky-scene-viewport"]'));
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
    expect(isSkyMapOpen()).toBe(true);
    state.confirm = vi.fn(async () => true);
    await act(async () => { root.render(h(SkyboxWorkspace)); });
    await act(async () => { doneButton().click(); });
    expect(isSkyMapOpen()).toBe(false);
  });

  it('keeps the sky map open when a skybox change is cancelled, and closes it on Don\'t Save', async () => {
    state.mapDirty = true;
    state.registry = registryWith(linkedSky(), createSkyboxDefinition({ id: 'sky_plain', name: 'Plain Sky', updatedAt: 1 }));
    await mount();
    const prompt = vi.fn(async () => 'cancel');
    installAssetClosePrompt(prompt);
    await act(async () => { await setSkyboxEditorAssetId('sky_plain'); });
    expect(prompt).toHaveBeenCalledTimes(1);
    expect(isSkyMapOpen()).toBe(true);
    installAssetClosePrompt(async () => 'discard');
    await act(async () => { await setSkyboxEditorAssetId('sky_plain'); });
    expect(isSkyMapOpen()).toBe(false);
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
    expect(isSkyMapOpen()).toBe(true);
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
    expect(isSkyMapOpen()).toBe(false);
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
    expect(isSkyMapOpen()).toBe(false);
    await act(async () => {
      root.render(h(SkyboxWorkspace));
      await Promise.resolve();
    });
    expect(loadSkySceneFile).toHaveBeenCalledTimes(1);
  });

  it('shows the hierarchy and sky scene before the scene file finishes loading', async () => {
    let release;
    loadSkySceneFile.mockImplementationOnce(() => new Promise((resolve) => {
      release = () => resolve({ schemaVersion: 2, name: 'sky_linked-scene', actors: [] });
    }));
    state.registry = registryWith(linkedSky());
    await mount();
    const pane = container.querySelector('[aria-label="Sky scene hierarchy"]');
    expect(pane).toBeTruthy();
    expect(isSkyMapOpen()).toBe(true);
    expect(doneButton()).toBeFalsy();
    const add = [...pane.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Add');
    expect(add?.disabled).toBe(true);
    await act(async () => {
      release();
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(doneButton()).toBeTruthy();
    expect([...container.querySelector('[aria-label="Sky scene hierarchy"]').querySelectorAll('button')]
      .find((b) => b.textContent.trim() === 'Add')?.disabled).toBe(false);
  });

  it('returns to the look preview when the linked sky scene file is missing', async () => {
    skySceneExists.mockResolvedValueOnce(false);
    state.registry = registryWith(linkedSky());
    await mount();
    expect(loadSkySceneFile).not.toHaveBeenCalled();
    expect(isSkyMapOpen()).toBe(false);
    expect(container.querySelector('[aria-label="Sky scene hierarchy"]')).toBeNull();
  });

  it('shows the shared hierarchy beside the sky scene while editing', async () => {
    state.registry = registryWith(linkedSky());
    await mount();
    const pane = container.querySelector('[aria-label="Sky scene hierarchy"]');
    expect(pane).toBeTruthy();
    await act(async () => { state.session.placeMeshAsset({ id: 'mesh_a', name: 'Tower' }, { x: 0, y: 0, z: 0 }); });
    expect(pane.textContent).toContain('Tower');
    expect(container.textContent).not.toContain('Prefab actors');
    expect(container.querySelector('[aria-label="Search inspector"]')).toBeTruthy();
    expect([...container.querySelectorAll('button')].some((b) => b.getAttribute('aria-label') === 'Save sky scene')).toBe(false);
    expect(container.textContent).not.toContain('Delete selected');
    expect(container.textContent).toContain('Location');
    expect(state.world.name).toBe('Test Room');
    state.mapDirty = false;
    await act(async () => { doneButton().click(); });
    expect(container.querySelector('[aria-label="Sky scene hierarchy"]')).toBeNull();
  });

  it('deletes the selected sky actor with Delete and keeps that key from the Level editor', async () => {
    state.registry = registryWith(linkedSky());
    await mount();
    await act(async () => { state.session.placeMeshAsset({ id: 'mesh_a', name: 'Tower' }, { x: 0, y: 0, z: 0 }); });
    const levelDelete = vi.fn();
    window.addEventListener('keydown', levelDelete);
    try {
      const viewport = container.querySelector('[data-testid="sky-scene-viewport"]');
      await act(async () => {
        viewport.dispatchEvent(new KeyboardEvent('keydown', { key: 'Delete', bubbles: true, cancelable: true }));
      });
      expect(state.session.world.actors).toHaveLength(0);
      expect(levelDelete).not.toHaveBeenCalled();
    } finally {
      window.removeEventListener('keydown', levelDelete);
    }
    expect(container.querySelector('.bb-skybox-editor-root').getAttribute('tabindex')).toBe('-1');
  });

  it('places a mesh dropped on the look preview where the new sky viewport is under the cursor', async () => {
    state.pose = { x: 200, y: 0, z: 300 };
    state.registry = registryWith(linkedSky());
    state.registry.assets.push(normalizeAssetEntry({ id: 'mesh_a', kind: 'mesh', name: 'Tower', path: 'meshes/a.glb' }));
    await mount();
    await act(async () => { doneButton().click(); });
    const stage = container.querySelector('.bb-skybox-editor__stage');
    const ev = new MouseEvent('drop', { bubbles: true, cancelable: true });
    Object.defineProperty(ev, 'dataTransfer', {
      value: {
        types: [ASSET_DRAG_MIME],
        getData: (m) => (m === ASSET_DRAG_MIME ? JSON.stringify({ id: 'mesh_a', kind: 'mesh' }) : ''),
      },
    });
    await act(async () => { stage.dispatchEvent(ev); });
    for (let i = 0; i < 20 && !state.session.world.actors.length; i += 1) {
      await act(async () => { await new Promise((r) => setTimeout(r, 20)); });
    }
    expect(state.session.world.actors).toHaveLength(1);
    expect(state.session.world.actors[0].transform.position).toMatchObject({ x: 200, z: 300 });
  });

  it('keeps unsaved sky map edits while the level plays and stops', async () => {
    state.registry = registryWith(linkedSky());
    await mount();
    await act(async () => { state.session.placeMeshAsset({ id: 'mesh_a', name: 'Tower' }, { x: 0, y: 0, z: 0 }); });
    for (const mode of ['play', 'edit']) {
      state.mode = mode;
      state.world = { name: 'Test Room' };
      await act(async () => { root.render(h(SkyboxWorkspace)); });
      await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
      expect(isSkyMapOpen()).toBe(true);
    }
    expect(loadSkySceneFile).toHaveBeenCalledTimes(1);
    expect(state.session.world.actors).toHaveLength(1);
  });
});
