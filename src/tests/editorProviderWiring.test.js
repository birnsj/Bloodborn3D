// @vitest-environment jsdom
/**
 * Wiring test for EditorProvider (src/editor/EditorContext.jsx), written before splitting that file.
 *
 * It pins what the provider itself owns, as opposed to the hooks under src/editor/provider/:
 * gizmo options pushed into the scene view, selection pushed to the runtime, history (execute,
 * undo, redo, flags, status), rename, the authoring-layer lock guards, runtime attach and asset
 * refresh, and Play / Stop. Load, save, dirty tracking and dialogs are covered by
 * editorLifecycle.test.js; the Play start gate by playStartupEditGate.test.js.
 *
 * No WebGL in jsdom: SceneView is a stand-in whose methods are spies. Everything else
 * (GameRuntime, history, serialization) is real.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, createElement as h, useEffect } from 'react';
import { createRoot } from 'react-dom/client';

const io = vi.hoisted(() => ({ levels: {} }));
const assetBrowser = vi.hoisted(() => ({
  value: {
    assetResolver: { id: 'resolver-1' },
    revision: 0,
    savePrefabDefinition: async () => null,
    getPrefabDefinition: async () => null,
    getPrefabDefinitionSync: () => null,
  },
}));
const views = vi.hoisted(() => ({ all: [] }));

vi.mock('../io/levelFileApi.js', () => ({
  loadLevelFile: vi.fn(async (name) => {
    if (!(name in io.levels)) throw new Error(`Level not found: ${name}`);
    return structuredClone(io.levels[name]);
  }),
  saveLevelFile: vi.fn(async () => ({ ok: true })),
  listLevels: vi.fn(async () => Object.keys(io.levels)),
}));
vi.mock('../editor/assets/AssetBrowserContext.jsx', () => ({
  useAssetBrowser: () => assetBrowser.value,
}));
vi.mock('../runtime/SceneView.js', async () => {
  const THREE = await import('three');
  const NOOPS = [
    'syncFromWorld', 'syncIncremental', 'setEditMode', 'setSelection', 'setGridSize', 'setRenderQuality', 'setAssetResolver',
    'setSize', 'setTransformMode', 'setPivotEditMode', 'setGizmoSpace', 'setScaleHandleStyle',
    'setLayerUi', 'setSurfaceSelection', 'setGeometrySelection', 'render', 'dispose',
  ];
  class FakeSceneView {
    constructor() {
      this.camera = new THREE.PerspectiveCamera(60, 1, 0.05, 500);
      this.selectedActorIds = [];
      this.gizmo = { setVisible() {} };
      for (const name of NOOPS) this[name] = vi.fn();
      views.all.push(this);
    }
  }
  return { SceneView: FakeSceneView };
});
vi.mock('../runtime/play/createPlayController.js', async () => {
  const THREE = await import('three');
  const { DEFAULT_WORLD_PLAY } = await import('../core/worldPlay.js');
  return {
    resolvePlaySettings() {
      return { ...DEFAULT_WORLD_PLAY, firstPerson: { ...DEFAULT_WORLD_PLAY.firstPerson } };
    },
    createPlayController() {
      const camera = new THREE.PerspectiveCamera();
      return {
        pawn: { camera, dispose() {}, setAspect() {} },
        player: { camera, start() {}, stop() {}, update() {}, syncCamera() {}, setLookOptions() {} },
        settings: { ...DEFAULT_WORLD_PLAY, firstPerson: { ...DEFAULT_WORLD_PLAY.firstPerson } },
      };
    },
  };
});

const { EditorProvider, useEditor } = await import('../editor/EditorContext.jsx');
const { EditorDialogProvider } = await import('../ui/dialogs/EditorDialogContext.jsx');
const { World } = await import('../core/World.js');
const { createBrushFromBounds } = await import('../editor/brushFactory.js');
const { serializeLevel } = await import('../serialization/LevelSerializer.js');

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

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

const latest = { editor: null };
function Probe() {
  const ed = useEditor();
  // Publish after commit, not during render (every render, so tests always see the newest context).
  useEffect(() => { latest.editor = ed; });
  return null;
}
const editor = () => latest.editor;
const actorIds = () => editor().world.actors.map((a) => a.id);
const actorName = (id) => editor().world.getActor(id).name;
const view = () => views.all[views.all.length - 1];
const settle = (ms = 300) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });

let container;
let root;
const tree = () => h(EditorDialogProvider, null, h(EditorProvider, null, h(Probe)));

async function mount({ attach = true } = {}) {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => { root.render(tree()); });
  if (attach) await act(async () => { editor().attachCanvas({}); });
  await settle();
}

async function select(...ids) {
  await act(async () => { editor().selectActors(ids); });
}
async function call(fn) {
  await act(async () => { fn(); });
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  vi.stubGlobal('requestAnimationFrame', () => 1);
  vi.stubGlobal('cancelAnimationFrame', () => {});
  io.levels = { 'test-room.json': makeLevel('Test Room', ['a', 'b', 'c']) };
  views.all.length = 0;
  assetBrowser.value = { ...assetBrowser.value, assetResolver: { id: 'resolver-1' }, revision: 0 };
});

afterEach(async () => {
  await act(async () => { root?.unmount(); });
  container?.remove();
  document.body.querySelectorAll('.bb-dialog-root').forEach((n) => n.remove());
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('EditorProvider — gizmo options', () => {
  it('transform mode is pushed into the scene view; unknown values fall back to move', async () => {
    await mount();
    expect(editor().transformMode).toBe('move');
    await call(() => editor().setTransformMode('rotate'));
    expect(editor().transformMode).toBe('rotate');
    expect(view().setTransformMode).toHaveBeenLastCalledWith('rotate');
    await call(() => editor().setTransformMode('bogus'));
    expect(editor().transformMode).toBe('move');
    expect(view().setTransformMode).toHaveBeenLastCalledWith('move');
  });

  it('pivot edit forces the move gizmo, and leaving move turns pivot edit off', async () => {
    await mount();
    await call(() => editor().setTransformMode('scale'));
    await call(() => editor().setPivotEditMode(true));
    expect(editor().pivotEditMode).toBe(true);
    expect(editor().transformMode).toBe('move');
    expect(view().setPivotEditMode).toHaveBeenLastCalledWith(true);
    expect(view().setTransformMode).toHaveBeenLastCalledWith('move');
    await call(() => editor().setTransformMode('rotate'));
    expect(editor().pivotEditMode).toBe(false);
  });

  it('gizmo space and scale handle style are pushed into the scene view and normalised', async () => {
    await mount();
    expect(editor().gizmoSpace).toBe('world');
    await call(() => editor().setGizmoSpace('local'));
    expect(editor().gizmoSpace).toBe('local');
    expect(view().setGizmoSpace).toHaveBeenLastCalledWith('local');
    await call(() => editor().setGizmoSpace('anything'));
    expect(editor().gizmoSpace).toBe('world');
    expect(editor().scaleHandleStyle).toBe('face');
    await call(() => editor().setScaleHandleStyle('gizmo'));
    expect(editor().scaleHandleStyle).toBe('gizmo');
    expect(view().setScaleHandleStyle).toHaveBeenLastCalledWith('gizmo');
  });

  it('cycleScaleTransform enters scale first, then toggles face and gizmo', async () => {
    await mount();
    let result;
    await call(() => { result = editor().cycleScaleTransform(); });
    expect(editor().transformMode).toBe('scale');
    expect(result).toBe('face');
    await call(() => { result = editor().cycleScaleTransform(); });
    expect(result).toBe('gizmo');
    expect(editor().scaleHandleStyle).toBe('gizmo');
    await call(() => { result = editor().cycleScaleTransform(); });
    expect(result).toBe('face');
  });
});

describe('EditorProvider — selection', () => {
  it('selecting actors updates the ids, the primary actor and the runtime selection', async () => {
    await mount();
    expect(editor().selectedActor).toBeNull();
    await select('a', 'c');
    expect(editor().selectedActorIds).toEqual(['a', 'c']);
    expect(editor().selectedActorId).toBe('c');
    expect(editor().selectedActor.id).toBe('c');
    expect(view().setSelection).toHaveBeenLastCalledWith(['a', 'c'], editor().world);
    await call(() => editor().deselectAllActors());
    expect(editor().selectedActorIds).toEqual([]);
    expect(view().setSelection).toHaveBeenLastCalledWith([], editor().world);
  });

  it('a surface pick is dropped when its actor leaves the selection', async () => {
    await mount();
    await select('a');
    await call(() => editor().setSelectedSurface({ actorId: 'a', surfaceId: 'top' }));
    expect(editor().selectedSurface).toEqual({ actorId: 'a', surfaceId: 'top' });
    await select('b');
    expect(editor().selectedSurface).toBeNull();
    expect(view().setSurfaceSelection).toHaveBeenLastCalledWith(null);
  });
});

describe('EditorProvider — history', () => {
  it('an edit runs through history: status, flags, revision and an incremental scene sync', async () => {
    await mount();
    const before = editor().revision;
    expect(editor().canUndo).toBe(false);
    await select('b');
    const syncs = view().syncIncremental.mock.calls.length;
    await call(() => editor().deleteSelected());
    expect(actorIds()).toEqual(['a', 'c']);
    expect(editor().canUndo).toBe(true);
    expect(editor().canRedo).toBe(false);
    expect(editor().status).toMatch(/delete/i);
    expect(editor().revision).toBeGreaterThan(before);
    expect(view().syncIncremental.mock.calls.length).toBeGreaterThan(syncs);
  });

  it('undo and redo restore and replay the edit, and report it in the status', async () => {
    await mount();
    await select('b');
    await call(() => editor().deleteSelected());
    await call(() => editor().undo());
    expect(actorIds()).toEqual(['a', 'b', 'c']);
    expect(editor().status).toMatch(/^Undo: /);
    expect(editor().canUndo).toBe(false);
    expect(editor().canRedo).toBe(true);
    await call(() => editor().redo());
    expect(actorIds()).toEqual(['a', 'c']);
    expect(editor().status).toMatch(/^Redo: /);
    expect(editor().canRedo).toBe(false);
  });

  it('undo and redo with nothing to do leave the status alone', async () => {
    await mount();
    await call(() => editor().setStatus('Marker'));
    await call(() => editor().undo());
    await call(() => editor().redo());
    expect(editor().status).toBe('Marker');
  });

  it('undo keeps only the selected actors that still exist', async () => {
    await mount();
    await select('b');
    await call(() => editor().deleteSelected());
    await select('a');
    await call(() => editor().undo());
    expect(actorIds()).toEqual(['a', 'b', 'c']);
    expect(editor().selectedActorIds).toEqual(['a']);
  });

  it('the camera bookmark path can execute a command through the context', async () => {
    await mount();
    expect(typeof editor().executeCommand).toBe('function');
  });
});

describe('EditorProvider — rename and the authoring-layer lock', () => {
  it('renames the primary selected actor as one undoable edit', async () => {
    await mount();
    await select('a', 'b');
    await call(() => editor().renameSelected('Hero'));
    expect(actorName('b')).toBe('Hero');
    expect(actorName('a')).toBe('Brush a');
    await call(() => editor().undo());
    expect(actorName('b')).toBe('Brush b');
  });

  it('renaming to the same name, or with nothing selected, does nothing', async () => {
    await mount();
    await call(() => editor().renameSelected('Anything'));
    await select('a');
    await call(() => editor().renameSelected('Brush a'));
    expect(editor().canUndo).toBe(false);
  });

  async function lockActorLayer(id) {
    let layerId;
    await call(() => { layerId = editor().createAuthoringLayer({ name: 'Locked layer' })?.id; });
    expect(layerId).toBeTruthy();
    await call(() => editor().assignActorsToAuthoringLayer([id], layerId));
    await call(() => editor().toggleAuthoringLayerLocked(layerId));
    return layerId;
  }

  it('an actor on a locked authoring layer reports as locked and cannot be renamed', async () => {
    await mount();
    await lockActorLayer('a');
    expect(editor().isEditorActorLocked(editor().world.getActor('a'))).toBe(true);
    expect(editor().isEditorActorLocked(editor().world.getActor('b'))).toBe(false);
    await select('a');
    await call(() => editor().renameSelected('Nope'));
    expect(actorName('a')).toBe('Brush a');
    expect(editor().status).toBe('Cannot rename: actor or authoring layer is locked.');
  });

  it('delete skips locked-layer actors; unlocking the layer frees them again', async () => {
    await mount();
    const layerId = await lockActorLayer('a');
    await select('a', 'b');
    await call(() => editor().deleteSelected());
    expect(actorIds()).toEqual(['a', 'c']);
    await call(() => editor().toggleAuthoringLayerLocked(layerId));
    expect(editor().isEditorActorLocked(editor().world.getActor('a'))).toBe(false);
  });

  it('layer UI state (hidden, locked) is pushed into the scene view', async () => {
    await mount();
    const layerId = await lockActorLayer('a');
    const last = view().setLayerUi.mock.calls.at(-1)[0];
    expect(last.locked.has(layerId)).toBe(true);
  });
});

describe('EditorProvider — runtime attach and asset refresh', () => {
  it('attachCanvas builds a runtime that gets the grid size, asset resolver and world', async () => {
    await mount();
    const runtime = editor().runtimeRef.current;
    expect(runtime).toBeTruthy();
    expect(runtime.world).toBe(editor().world);
    expect(view().setGridSize).toHaveBeenCalledWith(editor().gridSize);
    expect(view().setAssetResolver).toHaveBeenCalledWith(assetBrowser.value.assetResolver);
  });

  it('attaching again disposes the previous runtime', async () => {
    await mount();
    const first = editor().runtimeRef.current;
    const disposeSpy = vi.spyOn(first, 'dispose');
    await act(async () => { editor().attachCanvas({}); });
    expect(disposeSpy).toHaveBeenCalled();
    expect(editor().runtimeRef.current).not.toBe(first);
  });

  it('attachCanvas without a canvas does nothing', async () => {
    await mount({ attach: false });
    let result = 'unset';
    await act(async () => { result = editor().attachCanvas(null); });
    expect(result).toBeNull();
    expect(editor().runtimeRef.current).toBeNull();
  });

  it('a changed asset resolver reaches the runtime, and a new asset revision resyncs the world', async () => {
    await mount();
    const runtime = editor().runtimeRef.current;
    const resync = vi.spyOn(runtime, 'resyncWorld');
    const next = { id: 'resolver-2' };
    assetBrowser.value = { ...assetBrowser.value, assetResolver: next, revision: 1 };
    await act(async () => { root.render(tree()); });
    expect(view().setAssetResolver).toHaveBeenLastCalledWith(next);
    expect(resync).toHaveBeenCalled();
    // Material assets are separate from level undo: this does not make the level dirty.
    await settle();
    expect(editor().isDirty).toBe(false);
  });
});

describe('EditorProvider — Play and Stop', () => {
  it('stop in edit mode clears the selection and restores the status', async () => {
    await mount();
    await select('a');
    await call(() => editor().stop());
    expect(editor().selectedActorIds).toEqual([]);
    expect(editor().status).toBe('Edit mode restored');
    expect(editor().mode).toBe('edit');
  });

  it('the sky scene editor refuses to start Play', async () => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    await act(async () => {
      root.render(h(EditorDialogProvider, null, h(EditorProvider, { isSkyScene: true }, h(Probe))));
    });
    await act(async () => { editor().attachCanvas({}); });
    await settle();
    await act(async () => { await editor().play(); });
    expect(editor().mode).toBe('edit');
    expect(editor().status).toBe('Play is not available in the sky scene editor');
    expect(editor().allowSkyboxActor).toBe(false);
  });

  it('Play starts the runtime in play mode and Stop brings edit mode back', async () => {
    await mount();
    await act(async () => { await editor().play(); });
    await settle();
    expect(editor().mode).toBe('play');
    await act(async () => { editor().stop(); });
    await settle();
    expect(editor().mode).toBe('edit');
    expect(editor().status).toBe('Edit mode restored');
  });
});
