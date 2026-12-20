// @vitest-environment jsdom
/**
 * Sky scene editing uses the shell EditorProvider (beginSkySceneSession / endSkySceneSession).
 * Level panels drive the sky world; the open level is snapshotted and restored afterward.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, createElement as h } from 'react';
import { createRoot } from 'react-dom/client';
import { serializeLevel } from '../serialization/LevelSerializer.js';
import { World } from '../core/World.js';
import { createBrushFromBounds } from '../editor/brushFactory.js';

function makeLevel(name, actorIds) {
  const world = new World({ name, schemaVersion: 2 });
  actorIds.forEach((id, i) => {
    const actor = createBrushFromBounds({
      kind: 'box',
      min: { x: i * 300, y: 0, z: 0 },
      max: { x: i * 300 + 200, y: 100, z: 100 },
      gridSize: 25,
    });
    actor.id = id;
    actor.name = `Brush ${id}`;
    world.addActor(actor);
  });
  return serializeLevel(world);
}

vi.mock('../io/levelFileApi.js', () => ({
  loadLevelFile: vi.fn(async () => ({ schemaVersion: 2, name: 'Empty', actors: [] })),
  saveLevelFile: vi.fn(async () => ({ ok: true })),
  listLevels: vi.fn(async () => [{ name: 'test-room.json' }]),
  pickSaveLevelFile: vi.fn(async () => ({ cancelled: true })),
}));

vi.mock('../io/skySceneFileApi.js', async () => {
  const { serializeLevel: ser } = await import('../serialization/LevelSerializer.js');
  const { World: W } = await import('../core/World.js');
  const { createBrushFromBounds: brush } = await import('../editor/brushFactory.js');
  return {
    loadSkySceneFile: vi.fn(async () => {
      const world = new W({ name: 'Sky', schemaVersion: 2 });
      const actor = brush({
        kind: 'box',
        min: { x: 0, y: 0, z: 0 },
        max: { x: 100, y: 100, z: 100 },
        gridSize: 25,
      });
      actor.id = 'sky-1';
      actor.name = 'Box';
      world.addActor(actor);
      return ser(world);
    }),
    saveSkySceneFile: vi.fn(async () => ({ ok: true })),
    skySceneExists: vi.fn(async () => true),
  };
});

vi.mock('../editor/assets/AssetBrowserContext.jsx', () => ({
  useAssetBrowser: () => ({
    assetResolver: {},
    revision: 0,
    registry: { assets: [] },
    beginAssetDrag: () => {},
    refreshRegistry: async () => {},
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
const { SKY_SCENE_VIEWPORT_SCOPE } = await import('../editor/viewport/viewportScope.js');
const { isSkyboxActor } = await import('../rules/skyboxActorRule.js');

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const latest = { editor: null };
function Probe({ capture }) {
  capture(useEditor());
  return null;
}
const capture = (editorValue) => { latest.editor = editorValue; };
const editor = () => latest.editor;

let container;
let root;

async function flush() {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

async function mount({ startupLevel = null } = {}) {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => {
    root.render(h(
      EditorDialogProvider,
      null,
      h(EditorSettingsProvider, null, h(EditorProvider, { startupLevel }, h(Probe, { capture }))),
    ));
  });
  await flush();
}

function skyboxActorsIn(world) {
  return (world?.actors || []).filter(isSkyboxActor);
}

describe('sky scene shell session (Level panels)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    skySceneExists.mockImplementation(async () => true);
    loadSkySceneFile.mockImplementation(async () => {
      const world = new World({ name: 'Sky', schemaVersion: 2 });
      const actor = createBrushFromBounds({
        kind: 'box',
        min: { x: 0, y: 0, z: 0 },
        max: { x: 100, y: 100, z: 100 },
        gridSize: 25,
      });
      actor.id = 'sky-1';
      actor.name = 'Box';
      world.addActor(actor);
      return serializeLevel(world);
    });
    levelFileApi.loadLevelFile.mockImplementation(async () => ({ schemaVersion: 2, name: 'Empty', actors: [] }));
    latest.editor = null;
  });

  afterEach(() => {
    act(() => root?.unmount());
    container?.remove();
    root = null;
    container = null;
    latest.editor = null;
  });

  it('beginSkySceneSession loads through the sky API and never the Levels folder', async () => {
    await mount();
    await act(async () => {
      await editor().applyLevelData(makeLevel('Project', ['level-a']), {
        fileName: 'my-level.json',
        session: { kind: 'project', readOnlyDisk: false, lessonId: null, displayName: 'my-level.json' },
      });
    });
    await act(async () => {
      await editor().beginSkySceneSession({ sceneName: 'city-sky' });
    });
    await flush();
    expect(loadSkySceneFile).toHaveBeenCalledWith('city-sky');
    expect(levelFileApi.loadLevelFile).not.toHaveBeenCalled();
    expect(editor().isSkyScene).toBe(true);
    expect(editor().levelSession.kind).toBe('skyScene');
    expect(editor().world.getActor('sky-1')).toBeTruthy();
    expect(editor().world.getActor('level-a')).toBeFalsy();
  });

  it('saves through the sky scene API and never the Levels folder', async () => {
    await mount();
    await act(async () => {
      await editor().beginSkySceneSession({ sceneName: 'city-sky' });
    });
    await flush();
    await act(async () => { await editor().saveLevel(); });
    await flush();
    expect(saveSkySceneFile).toHaveBeenCalledTimes(1);
    expect(saveSkySceneFile.mock.calls[0][0]).toBe('city-sky');
    expect(levelFileApi.saveLevelFile).not.toHaveBeenCalled();
    // Sky scene API rejects `name.json`; keep the editor name bare after save.
    expect(editor().levelName).toBe('city-sky');
  });

  it('saveSkySceneAs writes under the new bare name and updates the session', async () => {
    await mount();
    await act(async () => {
      await editor().beginSkySceneSession({ sceneName: 'city-sky' });
    });
    await flush();
    await act(async () => {
      await editor().saveSkySceneAs('harbor-dusk');
    });
    await flush();
    expect(saveSkySceneFile).toHaveBeenCalledWith('harbor-dusk', expect.any(Object));
    expect(editor().levelName).toBe('harbor-dusk');
    expect(editor().levelSession.displayName).toBe('harbor-dusk');
  });

  it('a missing sky scene file starts empty and unsaved; onSceneSaved awaits before save resolves', async () => {
    skySceneExists.mockImplementation(async () => false);
    const order = [];
    const onSceneSaved = vi.fn(async () => {
      await new Promise((resolve) => setTimeout(resolve, 20));
      order.push('skybox linked');
    });
    await mount();
    await act(async () => {
      await editor().beginSkySceneSession({
        sceneName: 'new-sky',
        createIfMissing: true,
        onSceneSaved,
      });
    });
    await flush();
    expect(loadSkySceneFile).not.toHaveBeenCalled();
    expect(editor().isDirty).toBe(true);

    await act(async () => { await editor().saveLevel(); });
    order.push('save resolved');
    expect(saveSkySceneFile.mock.calls[0][0]).toBe('new-sky');
    expect(onSceneSaved).toHaveBeenCalledWith('new-sky');
    expect(order).toEqual(['skybox linked', 'save resolved']);
    expect(editor().isDirty).toBe(false);
  });

  it('refuses Play while editing a sky scene', async () => {
    await mount();
    await act(async () => {
      await editor().beginSkySceneSession({ sceneName: 'city-sky' });
    });
    await flush();
    await act(async () => { await editor().play(); });
    await flush();
    expect(editor().mode).toBe('edit');
    expect(editor().status).toContain('not available in the sky scene editor');
  });

  it('sets World Settings sky on Skybox drop; still adds no Skybox actor', async () => {
    await mount();
    await act(async () => {
      await editor().beginSkySceneSession({ sceneName: 'city-sky' });
    });
    await flush();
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

  it('keeps the open level until the sky scene world is applied', async () => {
    let releaseLoad;
    loadSkySceneFile.mockImplementation(() => new Promise((resolve) => {
      releaseLoad = () => {
        const world = new World({ name: 'Sky', schemaVersion: 2 });
        const actor = createBrushFromBounds({
          kind: 'box',
          min: { x: 0, y: 0, z: 0 },
          max: { x: 100, y: 100, z: 100 },
          gridSize: 25,
        });
        actor.id = 'sky-1';
        actor.name = 'Box';
        world.addActor(actor);
        resolve(serializeLevel(world));
      };
    }));
    await mount();
    await act(async () => {
      await editor().applyLevelData(makeLevel('Project', ['level-a']), {
        fileName: 'my-level.json',
        session: { kind: 'project', readOnlyDisk: false, lessonId: null, displayName: 'my-level.json' },
      });
    });
    let pending;
    await act(async () => {
      pending = editor().beginSkySceneSession({ sceneName: 'city-sky' });
      await Promise.resolve();
    });
    await flush();
    expect(editor().isSkyScene).toBe(false);
    expect(editor().world.getActor('level-a')).toBeTruthy();
    expect(editor().world.getActor('sky-1')).toBeFalsy();
    await act(async () => {
      releaseLoad();
      await pending;
    });
    await flush();
    expect(editor().isSkyScene).toBe(true);
    expect(editor().world.getActor('sky-1')).toBeTruthy();
    expect(editor().world.getActor('level-a')).toBeFalsy();
  });

  it('does not let a level load that started earlier replace the sky scene', async () => {
    let releaseLevel;
    levelFileApi.loadLevelFile.mockImplementation(() => new Promise((resolve) => {
      releaseLevel = () => resolve(makeLevel('Project', ['level-a']));
    }));
    await mount();
    await act(async () => {
      await editor().applyLevelData(makeLevel('Boot', ['boot-a']), {
        fileName: 'boot.json',
        session: { kind: 'project', readOnlyDisk: false, lessonId: null, displayName: 'boot.json' },
      });
    });
    let pendingLoad;
    await act(async () => {
      pendingLoad = editor().loadLevelUnchecked('my-level.json');
      await Promise.resolve();
    });
    await act(async () => {
      await editor().beginSkySceneSession({ sceneName: 'city-sky' });
    });
    await flush();
    expect(editor().isSkyScene).toBe(true);
    expect(editor().world.getActor('sky-1')).toBeTruthy();
    await act(async () => {
      releaseLevel();
      await pendingLoad;
    });
    await flush();
    expect(editor().isSkyScene).toBe(true);
    expect(editor().world.getActor('sky-1')).toBeTruthy();
    expect(editor().world.getActor('level-a')).toBeFalsy();
    await act(async () => {
      await editor().endSkySceneSession({ discardSky: true });
    });
    await flush();
    expect(editor().isSkyScene).toBe(false);
    expect(editor().world.getActor('boot-a')).toBeTruthy();
  });

  it('endSkySceneSession restores the project level and its dirty fingerprint', async () => {
    await mount();
    await act(async () => {
      await editor().applyLevelData(makeLevel('Project', ['level-a']), {
        fileName: 'my-level.json',
        session: { kind: 'project', readOnlyDisk: false, lessonId: null, displayName: 'my-level.json' },
        savedFingerprint: 'kept-dirty-baseline',
      });
    });
    expect(editor().isDirty).toBe(true);
    await act(async () => {
      await editor().beginSkySceneSession({ sceneName: 'city-sky' });
    });
    await flush();
    expect(editor().isSkyScene).toBe(true);
    await act(async () => {
      await editor().endSkySceneSession({ discardSky: true });
    });
    await flush();
    expect(editor().isSkyScene).toBe(false);
    expect(editor().levelName).toBe('my-level.json');
    expect(editor().world.getActor('level-a')).toBeTruthy();
    expect(editor().isDirty).toBe(true);
  });

  it('exposes the sky viewport scope constant for Level Viewport isolation', () => {
    expect(SKY_SCENE_VIEWPORT_SCOPE.isolated).toBe(true);
    expect(SKY_SCENE_VIEWPORT_SCOPE.storageKey).toBeTruthy();
  });
});
