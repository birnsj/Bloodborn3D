// @vitest-environment jsdom
/**
 * The Skybox workspace's sky scene editor is a nested EditorProvider. It loads the sky scene
 * named by the Skybox and saves it back through the sky scene API, never the Levels folder.
 * It has its own world and history, cannot start Play, and cannot hold a Skybox actor.
 * The viewport and panels are stubbed here (WebGL does not run in jsdom); the real layout is
 * checked in the browser.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, createElement as h, Fragment } from 'react';
import { createRoot } from 'react-dom/client';

vi.mock('../io/levelFileApi.js', () => ({
  loadLevelFile: vi.fn(async () => ({})),
  saveLevelFile: vi.fn(async () => ({ ok: true })),
  listLevels: vi.fn(async () => []),
}));

vi.mock('../io/skySceneFileApi.js', async () => {
  const { serializeLevel } = await import('../serialization/LevelSerializer.js');
  const { World } = await import('../core/World.js');
  return {
    loadSkySceneFile: vi.fn(async () => serializeLevel(new World({ name: 'Sky', schemaVersion: 2 }))),
    saveSkySceneFile: vi.fn(async () => ({ ok: true })),
    skySceneExists: vi.fn(async () => true),
  };
});

// The stub viewport sits inside the nested provider, so it is where the test reads the nested editor.
const latest = vi.hoisted(() => ({ editor: null, outer: null, scope: null }));
vi.mock('../editor/Viewport.jsx', async () => {
  const { useEditor } = await import('../editor/EditorContext.jsx');
  const { useViewportScope } = await import('../editor/viewport/viewportScope.js');
  return {
    Viewport: function ViewportStub() {
      latest.editor = useEditor();
      latest.scope = useViewportScope();
      return null;
    },
  };
});
vi.mock('../editor/layout/SceneOutliner.jsx', () => ({ SceneOutliner: () => null }));
vi.mock('../editor/layout/DetailsPanel.jsx', () => ({ DetailsPanel: () => null }));

// The Assets tab reads the registry and starts drags through the browser context.
const browser = vi.hoisted(() => ({ assets: [], beginAssetDrag: () => {} }));
vi.mock('../editor/assets/AssetBrowserContext.jsx', () => ({
  useAssetBrowser: () => ({
    assetResolver: {},
    revision: 0,
    registry: { assets: browser.assets },
    beginAssetDrag: (event, asset) => browser.beginAssetDrag(event, asset),
    savePrefabDefinition: async () => null,
    getPrefabDefinition: async () => null,
    getPrefabDefinitionSync: () => null,
  }),
}));

const { loadSkySceneFile, saveSkySceneFile, skySceneExists } = await import('../io/skySceneFileApi.js');
const levelFileApi = await import('../io/levelFileApi.js');
const { EditorProvider, useEditor } = await import('../editor/EditorContext.jsx');
const { EditorSettingsProvider } = await import('../editor/EditorSettingsContext.jsx');
const { EditorDialogProvider } = await import('../ui/dialogs/EditorDialogContext.jsx');
const { SkySceneEditor } = await import('../editor/skybox/SkySceneEditor.jsx');
const { isSkyboxActor } = await import('../rules/skyboxActorRule.js');

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const editor = () => latest.editor;
// Reports the outer editor's value to the test through the `capture` callback.
function OuterProbe({ capture }) {
  capture(useEditor());
  return null;
}
const outer = () => latest.outer;

let container;
let root;

async function flush() {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

/** Mounts the sky scene editor. With `withOuter`, it sits inside an outer editor like the real shell. */
async function mount(props, { withOuter = false } = {}) {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  const sky = h(SkySceneEditor, props);
  const body = withOuter
    ? h(EditorProvider, { startupLevel: null }, h(Fragment, null, h(OuterProbe, { capture: (value) => { latest.outer = value; } }), sky))
    : sky;
  await act(async () => {
    root.render(h(
      EditorDialogProvider,
      null,
      h(EditorSettingsProvider, null, body),
    ));
  });
  await flush();
}

function skyboxActorsIn(world) {
  return (world?.actors || []).filter(isSkyboxActor);
}

function clickSideTab(label) {
  const button = [...container.querySelectorAll('.bb-sky-scene-editor__tabs button')]
    .find((b) => b.textContent === label);
  act(() => { button.click(); });
}

describe('SkySceneEditor (nested sky scene editor)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    skySceneExists.mockImplementation(async () => true);
    browser.assets = [];
    browser.beginAssetDrag = vi.fn();
  });

  afterEach(() => {
    act(() => root?.unmount());
    container?.remove();
    root = null;
    container = null;
    latest.editor = null;
    latest.outer = null;
  });

  it('its viewport is isolated: own prefs key, no Level layout or live viewport slot', async () => {
    await mount({ sceneName: 'city-sky', onDirtyChange: vi.fn() });
    expect(latest.scope.isolated).toBe(true);
    expect(latest.scope.storageKey).toBeTruthy();
  });

  it('the Assets tab lists only meshes and prefabs, and switches back to Actors', async () => {
    browser.assets = [
      { id: 'pf_tree', kind: 'prefab', name: 'Tree' },
      { id: 'tex_sky', kind: 'texture', name: 'Sky texture' },
      { id: 'mesh_rock', kind: 'mesh', name: 'Rock' },
    ];
    await mount({ sceneName: 'city-sky', onDirtyChange: vi.fn() });
    expect(container.querySelector('.bb-sky-scene-assets')).toBeNull();
    clickSideTab('Assets');
    const items = [...container.querySelectorAll('.bb-sky-scene-assets__item')];
    expect(items.map((item) => item.textContent)).toEqual(['Mesh Rock', 'Prefab Tree']);
    expect(items.every((item) => item.getAttribute('draggable') === 'true')).toBe(true);
    clickSideTab('Actors');
    expect(container.querySelector('.bb-sky-scene-assets')).toBeNull();
  });

  it('dragging an asset row starts the Content Browser asset drag for that asset', async () => {
    browser.assets = [{ id: 'mesh_rock', kind: 'mesh', name: 'Rock' }];
    await mount({ sceneName: 'city-sky', onDirtyChange: vi.fn() });
    clickSideTab('Assets');
    const item = container.querySelector('.bb-sky-scene-assets__item');
    act(() => { item.dispatchEvent(new Event('dragstart', { bubbles: true })); });
    expect(browser.beginAssetDrag).toHaveBeenCalledTimes(1);
    expect(browser.beginAssetDrag.mock.calls[0][1]).toMatchObject({ id: 'mesh_rock', kind: 'mesh' });
  });

  it('loads the named sky scene file on mount and shows its name', async () => {
    await mount({ sceneName: 'city-sky', onDirtyChange: vi.fn() });
    expect(loadSkySceneFile).toHaveBeenCalledWith('city-sky');
    expect(levelFileApi.loadLevelFile).not.toHaveBeenCalled();
    expect(container.textContent).toContain('Sky scene: city-sky');
    expect(editor().world).not.toBeNull();
  });

  it('saves through the sky scene API and never the Levels folder', async () => {
    await mount({ sceneName: 'city-sky', onDirtyChange: vi.fn() });
    await act(async () => { await editor().saveLevel(); });
    await flush();
    expect(saveSkySceneFile).toHaveBeenCalledTimes(1);
    expect(saveSkySceneFile.mock.calls[0][0]).toBe('city-sky');
    expect(levelFileApi.saveLevelFile).not.toHaveBeenCalled();
  });

  it('a sky scene file that is not on disk starts empty and unsaved, and reports its save', async () => {
    skySceneExists.mockImplementation(async () => false);
    const onSceneSaved = vi.fn();
    await mount({ sceneName: 'new-sky', onDirtyChange: vi.fn(), onSceneSaved });
    expect(loadSkySceneFile).not.toHaveBeenCalled();
    expect(editor().world).not.toBeNull();
    // Nothing is written until the designer saves.
    expect(saveSkySceneFile).not.toHaveBeenCalled();
    expect(editor().isDirty).toBe(true);

    await act(async () => { await editor().saveLevel(); });
    await flush();
    expect(saveSkySceneFile.mock.calls[0][0]).toBe('new-sky');
    expect(onSceneSaved).toHaveBeenCalledWith('new-sky');
    expect(editor().isDirty).toBe(false);
  });

  it('refuses Play: the sky scene editor stays in edit mode', async () => {
    await mount({ sceneName: 'city-sky', onDirtyChange: vi.fn() });
    await act(async () => { await editor().play(); });
    await flush();
    expect(editor().mode).toBe('edit');
    expect(editor().status).toContain('not available in the sky scene editor');
  });

  it('refuses a Skybox actor: placing one in a sky scene adds nothing', async () => {
    await mount({ sceneName: 'city-sky', onDirtyChange: vi.fn() });
    expect(editor().allowSkyboxActor).toBe(false);
    let placed = 'unset';
    await act(async () => {
      placed = editor().placeEnvironment('skybox', { x: 0, y: 0, z: 0 }, { skyboxAssetId: 'sky_studio_hdr' });
    });
    await flush();
    expect(placed).toBeNull();
    expect(skyboxActorsIn(editor().world)).toHaveLength(0);
  });

  it('has its own world: the outer editor is untouched by the sky scene', async () => {
    await mount({ sceneName: 'city-sky', onDirtyChange: vi.fn() }, { withOuter: true });
    expect(editor().world).not.toBeNull();
    expect(outer().world).toBeNull();
    expect(outer().isDirty).toBe(false);
    expect(outer().mode).toBe('edit');
  });

  it('reports dirty state to its parent, starting clean', async () => {
    const onDirtyChange = vi.fn();
    await mount({ sceneName: 'city-sky', onDirtyChange });
    expect(onDirtyChange).toHaveBeenLastCalledWith(false);
  });
});
