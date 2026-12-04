// @vitest-environment jsdom
/**
 * The Skybox workspace's sky scene editor is a nested EditorProvider. It must load the sky
 * scene named by the Skybox and save it back through the sky scene API, never the Levels
 * folder. The viewport and panels are stubbed here (WebGL does not run in jsdom); the
 * real layout is checked in the browser.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, createElement as h } from 'react';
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
  };
});

// The stub viewport sits inside the nested provider, so it is where the test reads the nested editor.
const latest = vi.hoisted(() => ({ editor: null }));
vi.mock('../editor/Viewport.jsx', async () => {
  const { useEditor } = await import('../editor/EditorContext.jsx');
  return {
    Viewport: function ViewportStub() {
      latest.editor = useEditor();
      return null;
    },
  };
});
vi.mock('../editor/layout/SceneOutliner.jsx', () => ({ SceneOutliner: () => null }));
vi.mock('../editor/layout/DetailsPanel.jsx', () => ({ DetailsPanel: () => null }));

vi.mock('../editor/assets/AssetBrowserContext.jsx', () => ({
  useAssetBrowser: () => ({
    assetResolver: {},
    revision: 0,
    savePrefabDefinition: async () => null,
    getPrefabDefinition: async () => null,
    getPrefabDefinitionSync: () => null,
  }),
}));

const { loadSkySceneFile, saveSkySceneFile } = await import('../io/skySceneFileApi.js');
const levelFileApi = await import('../io/levelFileApi.js');
const { EditorSettingsProvider } = await import('../editor/EditorSettingsContext.jsx');
const { EditorDialogProvider } = await import('../ui/dialogs/EditorDialogContext.jsx');
const { SkySceneEditor } = await import('../editor/skybox/SkySceneEditor.jsx');

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const editor = () => latest.editor;

let container;
let root;

async function flush() {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

async function mount(props) {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => {
    root.render(h(
      EditorDialogProvider,
      null,
      h(
        EditorSettingsProvider,
        null,
        h(SkySceneEditor, props),
      ),
    ));
  });
  await flush();
}

describe('SkySceneEditor (nested sky scene editor)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    act(() => root?.unmount());
    container?.remove();
    root = null;
    container = null;
    latest.editor = null;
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

  it('refuses Play: the sky scene editor stays in edit mode', async () => {
    await mount({ sceneName: 'city-sky', onDirtyChange: vi.fn() });
    await act(async () => { await editor().play(); });
    await flush();
    expect(editor().mode).toBe('edit');
    expect(editor().status).toContain('not available in the sky scene editor');
  });

  it('reports dirty state to its parent, starting clean', async () => {
    const onDirtyChange = vi.fn();
    await mount({ sceneName: 'city-sky', onDirtyChange });
    expect(onDirtyChange).toHaveBeenLastCalledWith(false);
  });
});
