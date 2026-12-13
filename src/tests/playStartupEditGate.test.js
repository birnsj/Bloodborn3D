// @vitest-environment jsdom
/**
 * Regression: an edit made while Play is still starting (Rapier init is pending, `mode` is
 * still 'edit') must be blocked. Play snapshots the authored level before that wait, so an
 * edit accepted in the gap is discarded when Stop restores the snapshot. Covers World Settings,
 * component live edits and transform moves. Editing must work again after Stop and after a
 * failed start.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, createElement as h } from 'react';
import { createRoot } from 'react-dom/client';

const io = vi.hoisted(() => ({ levels: {} }));
/** Holds `PhysicsWorld.init()` open so the test controls how long Play stays pending. */
const gate = vi.hoisted(() => ({ wait: null, release: null, fail: false }));

vi.mock('../io/levelFileApi.js', () => ({
  loadLevelFile: vi.fn(async (name) => {
    if (!(name in io.levels)) throw new Error(`Level not found: ${name}`);
    return structuredClone(io.levels[name]);
  }),
  saveLevelFile: vi.fn(async () => ({ ok: true })),
  listLevels: vi.fn(async () => Object.keys(io.levels)),
}));

vi.mock('../editor/assets/AssetBrowserContext.jsx', () => ({
  useAssetBrowser: () => ({
    assetResolver: {},
    revision: 0,
    savePrefabDefinition: async () => null,
    getPrefabDefinition: async () => null,
    getPrefabDefinitionSync: () => null,
  }),
}));

vi.mock('../runtime/SceneView.js', async () => {
  const THREE = await import('three');
  class FakeSceneView {
    constructor() {
      this.camera = new THREE.PerspectiveCamera(60, 1, 0.05, 500);
      this.selectedActorIds = [];
      this.gizmo = { setVisible() {} };
    }

    syncFromWorld() {}
    syncIncremental() {}
    updateActorTransform() {}
    setEditMode() {}
    setSelection() {}
    setGridSize() {}
    setRenderQuality() {}
    setAssetResolver() {}
    setSize() {}
    setTransformMode() {}
    applyWorldScene() {}
    applyWorldAmbient() {}
    applyWorldRenderer() {}
    applyPostProcessing() {}
    render() {}
    dispose() {}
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
        player: {
          camera,
          start() {},
          stop() {},
          update() {},
          syncCamera() {},
          setLookOptions() {},
        },
        settings: { ...DEFAULT_WORLD_PLAY, firstPerson: { ...DEFAULT_WORLD_PLAY.firstPerson } },
      };
    },
  };
});

// Real Rapier, but init() waits on the gate (and can be made to fail).
vi.mock('../runtime/PhysicsWorld.js', async (importOriginal) => {
  const real = await importOriginal();
  class GatedPhysicsWorld extends real.PhysicsWorld {
    async init() {
      if (gate.wait) await gate.wait;
      if (gate.fail) throw new Error('Rapier init failed');
      return super.init();
    }
  }
  return { ...real, PhysicsWorld: GatedPhysicsWorld };
});

const { EditorProvider, useEditor } = await import('../editor/EditorContext.jsx');
const { EditorDialogProvider } = await import('../ui/dialogs/EditorDialogContext.jsx');
const { World } = await import('../core/World.js');
const { Actor } = await import('../core/Actor.js');
const { LightComponent } = await import('../components/LightComponent.js');
const { serializeLevel } = await import('../serialization/LevelSerializer.js');

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const latest = { editor: null };
function Probe({ capture }) {
  capture(useEditor());
  return null;
}
function capture(editorValue) {
  latest.editor = editorValue;
}
const editor = () => latest.editor;

let container;
let root;

const settle = (ms = 300) => act(async () => {
  await vi.advanceTimersByTimeAsync(ms);
});

async function mount() {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => {
    root.render(h(EditorDialogProvider, null, h(EditorProvider, null, h(Probe, { capture }))));
  });
  await act(async () => { editor().attachCanvas({}); });
  await settle();
}

/** Starts Play and leaves it waiting on Rapier init. Returns { playPromise } (boxed: an async function would otherwise await it). */
async function startPlayPending() {
  gate.wait = new Promise((resolve) => { gate.release = resolve; });
  let playPromise;
  await act(async () => { playPromise = editor().play(); });
  return { playPromise };
}

/** Every World Settings write path, with a patch that changes the default value. */
const WORLD_EDITS = [
  ['scene', (e, opts) => e.updateWorldScene({ background: '#123456' }, opts), (w) => w.scene],
  ['ambient', (e, opts) => e.updateWorldAmbient({ intensity: 0.9 }, opts), (w) => w.ambient],
  ['renderer', (e, opts) => e.updateWorldRenderer({ toneMappingExposure: 1.6 }, opts), (w) => w.renderer],
  ['play', (e, opts) => e.updateWorldPlay({ moveSpeed: 777 }, opts), (w) => w.play],
  ['postProcessing', (e, opts) => e.updateWorldPostProcessing({ enabled: true }, opts), (w) => w.postProcessing],
];

const snapshot = (world) => Object.fromEntries(
  WORLD_EDITS.map(([name, , read]) => [name, JSON.stringify(read(world))]),
);

/** Names of World Settings sections that differ from a snapshot (short failure output). */
const changedSections = (world, before) => {
  const now = snapshot(world);
  return WORLD_EDITS.map(([name]) => name).filter((name) => now[name] !== before[name]);
};

/** A level with a light to scrub and a crate to move. */
function levelWithActors() {
  const world = new World({ name: 'Test Room', schemaVersion: 2 });
  world.addActor(new Actor({
    id: 'lamp',
    name: 'Lamp',
    components: [new LightComponent({ intensity: 1, color: '#ffffff' })],
  }));
  world.addActor(new Actor({ id: 'crate', name: 'Crate' }));
  return world;
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  vi.stubGlobal('requestAnimationFrame', () => 1);
  vi.stubGlobal('cancelAnimationFrame', () => {});
  gate.wait = null;
  gate.release = null;
  gate.fail = false;
  io.levels = {
    'test-room.json': serializeLevel(levelWithActors()),
  };
});

afterEach(async () => {
  gate.release?.();
  await act(async () => { root?.unmount(); });
  container?.remove();
  document.body.querySelectorAll('.bb-dialog-root').forEach((n) => n.remove());
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('Play startup edit gate', () => {
  describe('World Settings', () => {
    it.each([
      ['live (scrub) edit', { undoable: false }],
      ['undoable edit', { undoable: true }],
    ])('blocks a %s while Play is pending, and allows it again after Stop', async (_label, opts) => {
      await mount();
      const world = editor().world;
      const before = snapshot(world);
      const hadUndo = editor().canUndo;

      const { playPromise } = await startPlayPending();
      // The gap under test: Play is starting but the editor mode has not changed yet.
      expect(editor().mode).toBe('edit');

      await act(async () => {
        for (const [, edit] of WORLD_EDITS) edit(editor(), opts);
      });
      expect(changedSections(world, before)).toEqual([]);
      expect(editor().canUndo).toBe(hadUndo);

      await act(async () => { gate.release(); await playPromise; });
      await settle();
      expect(editor().mode).toBe('play');
      await act(async () => { editor().stop(); });
      await settle();
      expect(editor().mode).toBe('edit');
      // Stop restores the pre-Play level: nothing the blocked edits tried to write survives.
      expect(changedSections(editor().world, before)).toEqual([]);

      // Editing works again after Stop.
      await act(async () => {
        for (const [, edit] of WORLD_EDITS) edit(editor(), { undoable: true });
      });
      const after = snapshot(editor().world);
      for (const [name] of WORLD_EDITS) {
        expect(after[name], `${name} changes after Stop`).not.toBe(before[name]);
      }
      expect(editor().canUndo).toBe(true);
    });

    it('allows World Settings edits again after a failed Play start', async () => {
      await mount();
      const before = snapshot(editor().world);
      gate.fail = true;
      const { playPromise } = await startPlayPending();

      await act(async () => {
        editor().updateWorldScene({ background: '#123456' }, { undoable: false });
      });
      expect(changedSections(editor().world, before)).toEqual([]);

      await act(async () => { gate.release(); await playPromise; });
      await settle();
      expect(editor().mode).toBe('edit');

      await act(async () => {
        editor().updateWorldScene({ background: '#123456' }, { undoable: true });
      });
      expect(changedSections(editor().world, before)).toEqual(['scene']);
      expect(editor().canUndo).toBe(true);
    });
  });

  describe('selected actor edits', () => {
    it('blocks a light live edit while Play is pending, and allows it again after Stop', async () => {
      await mount();
      await act(async () => { editor().selectActors(['lamp']); });
      const lightOf = () => editor().world.getActor('lamp').getComponent('Light');
      const originalIntensity = lightOf().intensity;

      const { playPromise } = await startPlayPending();
      await act(async () => {
        editor().updateSelectedLight({ intensity: 3 }, { undoable: false });
      });
      expect(lightOf().intensity).toBe(originalIntensity);

      await act(async () => { gate.release(); await playPromise; });
      await settle();
      await act(async () => { editor().stop(); });
      await settle();
      expect(lightOf().intensity).toBe(originalIntensity);
      // Stop restores the level and clears the selection, so select the actor again.
      await act(async () => { editor().selectActors(['lamp']); });

      await act(async () => {
        editor().updateSelectedLight({ intensity: 3 }, { undoable: true });
      });
      expect(lightOf().intensity).toBe(3);
      expect(editor().canUndo).toBe(true);
    });

    it('blocks a transform move while Play is pending, and allows it again after Stop', async () => {
      await mount();
      await act(async () => { editor().selectActors(['crate']); });
      const positionOf = () => editor().world.getActor('crate').transform.position.x;

      const { playPromise } = await startPlayPending();
      await act(async () => {
        editor().updateSelectedTransform({ position: { x: 500, y: 0, z: 0 } }, { snap: false });
      });
      expect(positionOf()).toBe(0);

      await act(async () => { gate.release(); await playPromise; });
      await settle();
      await act(async () => { editor().stop(); });
      await settle();
      expect(positionOf()).toBe(0);
      await act(async () => { editor().selectActors(['crate']); });

      await act(async () => {
        editor().updateSelectedTransform({ position: { x: 500, y: 0, z: 0 } }, { snap: false });
      });
      expect(positionOf()).toBe(500);
      expect(editor().canUndo).toBe(true);
    });
  });
});
