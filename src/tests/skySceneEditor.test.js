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
vi.mock('../editor/layout/ContentBrowser.jsx', async () => {
  const { createElement } = await import('react');
  return {
    ContentBrowser: ({ docked }) => createElement('div', { className: 'content-browser-stub', 'data-docked': String(docked) }),
  };
});
vi.mock('../editor/layout/AssetViewer.jsx', async () => {
  const { createElement } = await import('react');
  return {
    AssetViewer: ({ docked }) => createElement('div', { className: 'asset-viewer-stub', 'data-docked': String(docked) }),
  };
});

// The Content Browser and Asset Viewer read the shared asset library. Here they are stubbed, so the
// test only checks where the sky scene editor places them.
vi.mock('../editor/assets/AssetBrowserContext.jsx', () => ({
  useAssetBrowser: () => ({
    assetResolver: {},
    revision: 0,
    registry: { assets: [] },
    beginAssetDrag: () => {},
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

describe('SkySceneEditor (nested sky scene editor)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    skySceneExists.mockImplementation(async () => true);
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

  it('puts the Content Browser on the left, the Asset Viewer under the viewport, and Outliner over Details on the right', async () => {
    await mount({ sceneName: 'city-sky', onDirtyChange: vi.fn() });
    const left = container.querySelector('.bb-sky-scene-editor__left');
    expect(left.querySelector('.content-browser-stub').getAttribute('data-docked')).toBe('true');
    const centre = container.querySelector('.bb-sky-scene-editor__centre');
    expect(centre.querySelector('.bb-sky-scene-editor__viewport')).not.toBeNull();
    expect(centre.querySelector('.bb-sky-scene-editor__assets .asset-viewer-stub')).not.toBeNull();
    const right = container.querySelector('.bb-sky-scene-editor__right');
    expect(right.querySelector('.bb-sky-scene-editor__outliner')).not.toBeNull();
    expect(right.querySelector('.bb-sky-scene-editor__details')).not.toBeNull();
    // Drag sashes between columns and stacked panels (sizes persist in localStorage).
    expect(container.querySelectorAll('.bb-sky-scene-editor__sash').length).toBeGreaterThanOrEqual(3);
    // The old Actors / Assets tab strip is gone.
    expect(container.querySelector('.bb-sky-scene-editor__tabs')).toBeNull();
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

  it('the save does not finish until the Skybox link is written (the registry refresh reads after it)', async () => {
    skySceneExists.mockImplementation(async () => false);
    const order = [];
    const onSceneSaved = vi.fn(async () => {
      await new Promise((resolve) => setTimeout(resolve, 20));
      order.push('skybox linked');
    });
    await mount({ sceneName: 'new-sky', onDirtyChange: vi.fn(), onSceneSaved });
    await act(async () => { await editor().saveLevel(); });
    order.push('save resolved');
    expect(order).toEqual(['skybox linked', 'save resolved']);
  });

  it('refuses Play: the sky scene editor stays in edit mode', async () => {
    await mount({ sceneName: 'city-sky', onDirtyChange: vi.fn() });
    await act(async () => { await editor().play(); });
    await flush();
    expect(editor().mode).toBe('edit');
    expect(editor().status).toContain('not available in the sky scene editor');
  });

  it('sets World Settings sky on Skybox drop; still adds no Skybox actor', async () => {
    await mount({ sceneName: 'city-sky', onDirtyChange: vi.fn() });
    expect(editor().allowSkyboxActor).toBe(false);
    let placed = 'unset';
    await act(async () => {
      placed = editor().placeEnvironment('skybox', { x: 0, y: 0, z: 0 }, { skyboxAssetId: 'sky_studio_hdr' });
    });
    await flush();
    expect(placed).toBeNull();
    expect(skyboxActorsIn(editor().world)).toHaveLength(0);
    expect(editor().world.scene.skyboxAssetId).toBe('sky_studio_hdr');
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
