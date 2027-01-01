// @vitest-environment jsdom
/**
 * Removing, placing, unpacking, duplicating and syncing socketed prefabs must never
 * leave an orphaned socket: the level would then refuse to save or reload.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, createElement as h } from 'react';
import { createRoot } from 'react-dom/client';

const io = vi.hoisted(() => ({ levels: {}, saveLevelFile: null }));
const prefabs = vi.hoisted(() => ({ defs: new Map() }));

vi.mock('../io/levelFileApi.js', () => {
  io.saveLevelFile = vi.fn(async () => ({ ok: true }));
  return {
    loadLevelFile: async (name) => structuredClone(io.levels[name]),
    saveLevelFile: io.saveLevelFile,
    listLevels: async () => Object.keys(io.levels),
    pickSaveLevelFile: vi.fn(),
  };
});

const assetBrowser = vi.hoisted(() => ({ value: null }));
vi.mock('../editor/assets/AssetBrowserContext.jsx', () => ({
  useAssetBrowser: () => assetBrowser.value,
}));

// No WebGL in jsdom. The stand-in keeps the real socket rebuild the scene view runs on every sync.
vi.mock('../runtime/SceneView.js', async () => {
  const THREE = await import('three');
  const { rebuildScenePrefabSockets } = await import('../runtime/sceneView/prefabSocketSync.js');
  class FakeSceneView {
    constructor() {
      this.camera = new THREE.PerspectiveCamera(60, 1, 0.05, 500);
      this.selectedActorIds = [];
      this.gizmo = { setVisible() {} };
    }

    syncFromWorld(world) { this.world = world; rebuildScenePrefabSockets(this, world); }
    syncIncremental() { if (this.world) rebuildScenePrefabSockets(this, this.world); }
    setAssetResolver(resolver) { this.assetResolver = resolver; }
    setEditMode() {}
    setSelection() {}
    setGridSize() {}
    setRenderQuality() {}
    setSize() {}
    setTransformMode() {}
    render() {}
    dispose() {}
  }
  return { SceneView: FakeSceneView };
});
vi.mock('../runtime/play/createPlayController.js', async () => {
  const THREE = await import('three');
  const { DEFAULT_WORLD_PLAY } = await import('../core/World.js');
  const settings = () => ({ ...DEFAULT_WORLD_PLAY, firstPerson: { ...DEFAULT_WORLD_PLAY.firstPerson } });
  return {
    resolvePlaySettings: settings,
    createPlayController() {
      const camera = new THREE.PerspectiveCamera();
      return {
        pawn: { camera, dispose() {}, setAspect() {} },
        player: {
          camera, start() {}, stop() {}, update() {}, syncCamera() {}, setLookOptions() {},
        },
        settings: settings(),
      };
    },
  };
});

const { EditorProvider, useEditor } = await import('../editor/EditorContext.jsx');
const { EditorDialogProvider } = await import('../ui/dialogs/EditorDialogContext.jsx');
const { World } = await import('../core/World.js');
const { instantiatePrefab } = await import('../prefabs/prefabOps.js');
const { createPrefabInstance, prefabInstanceForDisk } = await import('../prefabs/prefabInstance.js');
const { normalizePrefabDefinition } = await import('../prefabs/PrefabDefinition.js');
const { instanceSocketId, rebuildWorldPrefabSockets, rebuildWorldPrefabSocketsSync } = await import('../prefabs/prefabSocketParenting.js');
const { serializeLevel } = await import('../serialization/LevelSerializer.js');
const { createOwnedMapSession } = await import('../editor/ownedMap/ownedMapSession.js');
const { commitDuplicateAndSnap } = await import('../editor/snappingHelper/commitSnap.js');
const { RemoveActorsCommand } = await import('../editor/history/commands.js');
const { deserializeLevel } = await import('../serialization/LevelDeserializer.js');

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const templateActor = (id, parentId) => ({
  id,
  name: id,
  parentId,
  transform: { position: { x: 0, y: 0, z: 0 }, rotation: { x: 0, y: 0, z: 0 }, scale: { x: 1, y: 1, z: 1 } },
  components: [],
});

/** A body with one socket, and a sight attached to that socket. */
const GUN = normalizePrefabDefinition({
  id: 'prefab_gun',
  name: 'Gun',
  actors: [templateActor('tpl_body', null), templateActor('tpl_sight', 'sock_sight')],
  rootTemplateIds: ['tpl_body'],
  sockets: [{ id: 'sock_sight', name: 'Sight', parentId: 'tpl_body' }],
});
/** Body and grip; the sight hangs on a socket owned by the grip, and the aim socket has no owner. */
const RIG = normalizePrefabDefinition({
  id: 'prefab_rig',
  name: 'Rig',
  actors: [templateActor('tpl_body', null), templateActor('tpl_grip', 'tpl_body')],
  rootTemplateIds: ['tpl_body'],
  sockets: [
    { id: 'sock_grip', name: 'Grip', parentId: 'tpl_grip' },
    { id: 'sock_aim', name: 'Aim', parentId: null },
  ],
});

/** A child prefab as it is read from disk: no actors or sockets of its own. */
const CHILD = normalizePrefabDefinition(prefabInstanceForDisk(
  createPrefabInstance(GUN, { id: 'prefab_child', name: 'Child Gun' }),
));
const definition = (id) => prefabs.defs.get(id) || null;

const place = (world, def) => instantiatePrefab(def, world, {
  position: { x: 0, y: 0, z: 0 },
  getDefinition: definition,
});
const rootOf = (placed) => placed.rootActorIds[0];
const socketOf = (placed) => instanceSocketId(placed.instanceId, 'sock_sight');
const socketIds = (world) => world.sockets.map((socket) => socket.id).sort();
/** Save then load, as the level file API and the editor do. Throws on an orphan. */
const reload = (world) => deserializeLevel(serializeLevel(world), { validateGeometry: false });

describe('socket rebuild', () => {
  beforeEach(() => {
    prefabs.defs = new Map([[GUN.id, GUN], [CHILD.id, CHILD]]);
  });

  it('derives a child prefab’s sockets from its parent', async () => {
    const world = new World({ name: 'Child', schemaVersion: 2 });
    const placed = place(world, CHILD);
    rebuildWorldPrefabSocketsSync(world, definition);
    expect(socketIds(world)).toEqual([socketOf(placed)]);
    await rebuildWorldPrefabSockets(world, async (id) => definition(id));
    expect(socketIds(world)).toEqual([socketOf(placed)]);
    expect(() => reload(world)).not.toThrow();
  });

  it('keeps a child prefab’s sockets while its parent is not loaded yet', () => {
    const world = new World({ name: 'Child', schemaVersion: 2 });
    const placed = place(world, CHILD);
    rebuildWorldPrefabSocketsSync(world, (id) => (id === CHILD.id ? CHILD : null));
    expect(socketIds(world)).toEqual([socketOf(placed)]);
  });
});

describe('parts and ownerless sockets', () => {
  beforeEach(() => {
    prefabs.defs = new Map([[RIG.id, RIG]]);
  });

  const setup = () => {
    const world = new World({ name: 'Rig', schemaVersion: 2 });
    const placed = place(world, RIG);
    rebuildWorldPrefabSocketsSync(world, definition);
    const part = (id) => world.actors.find((actor) => actor.prefab?.templateId === id).id;
    return { world, placed, part, socket: (id) => instanceSocketId(placed.instanceId, id) };
  };
  const remove = (world, ids) => {
    const command = new RemoveActorsCommand({ world, actorIds: ids });
    command.do();
    rebuildWorldPrefabSocketsSync(world, definition);
    return command;
  };

  it('a deleted part takes its socket, and the next sync does not bring it back', () => {
    const { world, part, socket } = setup();
    const command = remove(world, [part('tpl_grip')]);
    expect(socketIds(world)).toEqual([socket('sock_aim')]);
    expect(() => reload(world)).not.toThrow();
    command.undo();
    rebuildWorldPrefabSocketsSync(world, definition);
    expect(socketIds(world)).toEqual([socket('sock_aim'), socket('sock_grip')]);
  });

  it('the last part takes the ownerless socket too, unless something hangs on it', () => {
    const empty = setup();
    const command = remove(empty.world, [empty.part('tpl_body')]);
    expect(empty.world.sockets).toEqual([]);
    command.undo();
    expect(empty.world.sockets).toHaveLength(2);

    const held = setup();
    const lamp = place(held.world, RIG);
    const lampRoot = held.world.getActor(rootOf(lamp));
    lampRoot.parentId = held.socket('sock_aim');
    remove(held.world, [held.part('tpl_body')]);
    expect(socketIds(held.world)).toContain(held.socket('sock_aim'));
    expect(() => reload(held.world)).not.toThrow();
  });
});

describe('socketed prefabs in the level editor', () => {
  let container;
  let root;
  let api;

  const editor = () => api;
  const Probe = () => { api = useEditor(); return null; };
  const settle = () => act(async () => { await vi.advanceTimersByTimeAsync(300); });
  const run = async (action) => {
    await act(async () => { await action(); });
    await settle();
  };

  /** Mount the editor on a level holding `build(world)`'s placements. */
  async function open(build) {
    const world = new World({ name: 'Socket Room', schemaVersion: 2 });
    const built = build?.(world);
    io.levels = { 'test-room.json': serializeLevel(world) };
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    await act(async () => {
      root.render(h(EditorDialogProvider, null, h(EditorProvider, null, h(Probe))));
    });
    await act(async () => { editor().attachCanvas({}); });
    await settle();
    return built;
  }

  async function remove(actorId) {
    await run(() => editor().selectActors([actorId]));
    await run(() => editor().deleteSelected());
  }

  /** Save through the editor and load what was written. */
  async function savedAndReloaded() {
    io.saveLevelFile.mockClear();
    await run(() => editor().saveLevel());
    const [, data] = io.saveLevelFile.mock.calls[0];
    return deserializeLevel(data, { validateGeometry: false });
  }

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    vi.stubGlobal('requestAnimationFrame', () => 1);
    vi.stubGlobal('cancelAnimationFrame', () => {});
    prefabs.defs = new Map([[GUN.id, GUN], [CHILD.id, CHILD]]);
    const resolver = {
      getPrefabDefinition: async (id) => definition(id),
      getPrefabDefinitionSync: definition,
    };
    assetBrowser.value = {
      assetResolver: resolver,
      revision: 0,
      savePrefabDefinition: async () => null,
      ...resolver,
    };
  });

  afterEach(async () => {
    await act(async () => { root?.unmount(); });
    container?.remove();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('deletes the socket with its instance, and undo and redo restore both', async () => {
    const placed = await open((world) => place(world, GUN));
    const before = serializeLevel(editor().world);

    await remove(rootOf(placed));
    expect(editor().world.actors).toHaveLength(0);
    expect(editor().world.sockets).toEqual([]);
    expect((await savedAndReloaded()).actors).toHaveLength(0);

    await run(() => editor().undo());
    expect(serializeLevel(editor().world)).toEqual(before);
    expect((await savedAndReloaded()).sockets).toHaveLength(1);

    await run(() => editor().redo());
    expect(editor().world.sockets).toEqual([]);
    expect(() => reload(editor().world)).not.toThrow();
  });

  it('undoing a placement takes its socket back, and redo restores it', async () => {
    await open();
    await run(() => editor().placePrefabAsset(GUN.id, { x: 0, y: 0, z: 0 }));
    const placedSockets = socketIds(editor().world);
    expect(placedSockets).toHaveLength(1);

    await run(() => editor().undo());
    expect(editor().world.actors).toHaveLength(0);
    expect(editor().world.sockets).toEqual([]);
    expect(() => reload(editor().world)).not.toThrow();

    await run(() => editor().redo());
    expect(socketIds(editor().world)).toEqual(placedSockets);
    expect((await savedAndReloaded()).actors).toHaveLength(2);
  });

  it('keeps a placed child prefab’s socket through sync, save and Play/Stop', async () => {
    await open();
    await run(() => editor().placePrefabAsset(CHILD.id, { x: 0, y: 0, z: 0 }));
    const before = serializeLevel(editor().world);
    expect(before.sockets).toHaveLength(1);
    expect((await savedAndReloaded()).sockets).toHaveLength(1);

    await run(() => editor().play());
    expect(editor().mode).toBe('play');
    await run(() => editor().stop());
    expect(serializeLevel(editor().world)).toEqual(before);
  });

  it('keeps unpacked sockets beside other instances, through undo, sync, save and Play/Stop', async () => {
    const [first, second] = await open((world) => [place(world, GUN), place(world, GUN)]);
    const both = [socketOf(first), socketOf(second)].sort();

    await run(() => editor().selectActors([rootOf(first)]));
    await run(() => editor().unpackSelectedPrefab());
    expect(editor().world.getActor(rootOf(first)).prefab).toBeFalsy();
    expect(socketIds(editor().world)).toEqual(both);

    await run(() => editor().undo());
    expect(socketIds(editor().world)).toEqual(both);
    await run(() => editor().redo());

    await run(() => editor().applyPrefabSourceUpdate(GUN.id));
    expect(socketIds(editor().world)).toEqual(both);
    expect((await savedAndReloaded()).sockets).toHaveLength(2);

    const before = serializeLevel(editor().world);
    await run(() => editor().play());
    await run(() => editor().stop());
    expect(serializeLevel(editor().world)).toEqual(before);
  });

  it('deleting an unpacked object removes its socket, and undo brings it back', async () => {
    const [first] = await open((world) => [place(world, GUN), place(world, GUN)]);
    await run(() => editor().selectActors([rootOf(first)]));
    await run(() => editor().unpackSelectedPrefab());
    const before = serializeLevel(editor().world);

    await remove(rootOf(first));
    expect(editor().world.sockets).toHaveLength(1);
    expect(() => reload(editor().world)).not.toThrow();

    await run(() => editor().undo());
    expect(serializeLevel(editor().world)).toEqual(before);
    expect((await savedAndReloaded()).sockets).toHaveLength(2);
  });

  /** Copies of body and sight hang together, independently of the originals. */
  function expectOwnSockets(world, original) {
    const originals = new Set(original.actors.map((actor) => actor.id));
    const copies = world.actors.filter((actor) => !originals.has(actor.id));
    const body = copies.find((actor) => !actor.parentId);
    const sight = copies.find((actor) => actor.parentId);
    const socket = world.sockets.find((entry) => entry.id === sight.parentId);
    expect(socket.parentId).toBe(body.id);
    expect(world.sockets).toHaveLength(2);
    return body.id;
  }

  it.each([
    ['Duplicate', () => editor().duplicateSelected()],
    ['Duplicate and snap', () => {
      const ids = [...editor().selectedActorIds];
      return commitDuplicateAndSnap({
        world: editor().world,
        selectedIds: ids,
        source: { actorId: ids[0], world: { x: 0, y: 0, z: 0 } },
        target: { world: { x: 100, y: 0, z: 0 } },
        duplicateSelected: editor().duplicateSelected,
        executeCommand: editor().executeCommand,
      });
    }],
  ])('%s of an unpacked object gives the copy its own socket', async (_label, duplicate) => {
    const placed = await open((world) => place(world, GUN));
    await run(() => editor().selectActors([rootOf(placed)]));
    await run(() => editor().unpackSelectedPrefab());
    const before = serializeLevel(editor().world);
    await run(() => editor().selectActors(before.actors.map((actor) => actor.id)));

    await run(duplicate);
    const copy = expectOwnSockets(editor().world, before);
    expect((await savedAndReloaded()).actors).toHaveLength(4);

    await run(() => editor().undo());
    expect(serializeLevel(editor().world)).toEqual(before);
    await run(() => editor().redo());
    expect(expectOwnSockets(editor().world, before)).toBe(copy);

    // Deleting the originals leaves the copies whole.
    await remove(before.actors.find((actor) => !actor.parentId).id);
    expect(editor().world.actors).toHaveLength(2);
    expect(() => reload(editor().world)).not.toThrow();
  });

  it('copies an ownerless socket with a whole unpacked object, not with part of one', async () => {
    prefabs.defs.set(RIG.id, RIG);
    await open((world) => place(world, RIG));
    const parts = editor().world.actors.map((actor) => actor.id);
    const grip = editor().world.actors.find((actor) => actor.parentId).id;
    await run(() => editor().selectActors([parts[0]]));
    await run(() => editor().unpackSelectedPrefab());
    const names = () => editor().world.sockets.map((socket) => socket.name).sort();

    await run(() => editor().selectActors(parts.filter((id) => id !== grip)));
    await run(() => editor().duplicateSelected());
    expect(names()).toEqual(['Aim', 'Grip']);
    await run(() => editor().undo());

    await run(() => editor().selectActors(parts));
    await run(() => editor().duplicateSelected());
    expect(names()).toEqual(['Aim', 'Aim', 'Grip', 'Grip']);
    expect(new Set(socketIds(editor().world)).size).toBe(4);
  });

  it('duplicating only a socket-attached part keeps it on the original socket', async () => {
    const placed = await open((world) => place(world, GUN));
    const sight = editor().world.actors.find((actor) => actor.parentId === socketOf(placed));
    await run(() => editor().selectActors([sight.id]));
    await run(() => editor().duplicateSelected());
    expect(editor().world.actors).toHaveLength(3);
    expect(editor().world.actors.at(-1).parentId).toBe(socketOf(placed));
    expect(socketIds(editor().world)).toEqual([socketOf(placed)]);
    expect((await savedAndReloaded()).actors).toHaveLength(3);
  });

  it('the owned-map editor duplicates unpacked sockets too', () => {
    const world = new World({ name: 'Map', schemaVersion: 2 });
    const placed = place(world, GUN);
    for (const actor of world.actors) actor.prefab = null;
    const session = createOwnedMapSession();
    session.load(serializeLevel(world));
    const current = () => session.snapshot().world;
    const before = current().actors.map((actor) => actor.id);
    // Sight selected first: the owner need not come before the part that hangs on it.
    for (const id of [...before].reverse()) session.selectActor(id, { additive: true });
    session.duplicateSelected();
    const copies = current().actors.filter((actor) => !before.includes(actor.id));
    const sight = copies.find((actor) => actor.parentId?.includes('::'));
    expect(sight.parentId).not.toBe(socketOf(placed));
    const socket = current().sockets.find((entry) => entry.id === sight.parentId);
    expect(copies.map((actor) => actor.id)).toContain(socket.parentId);
    expect(() => reload(current())).not.toThrow();
  });

  it('keeps authored sockets when a prefab instance is deleted', async () => {
    const authored = { id: 'sock_authored', name: 'Authored', parentId: null };
    const placed = await open((world) => {
      world.sockets = [authored];
      return place(world, GUN);
    });
    await remove(rootOf(placed));
    expect(socketIds(editor().world)).toEqual(['sock_authored']);
  });
});
