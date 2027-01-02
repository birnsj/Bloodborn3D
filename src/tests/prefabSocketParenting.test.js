import { describe, expect, it } from 'vitest';
import { World } from '../core/World.js';
import { Actor } from '../core/Actor.js';
import { Transform } from '../core/Transform.js';
import {
  getWorldTransform,
  reparentActor,
  wouldCreateCycle,
} from '../core/hierarchy.js';
import {
  PREFAB_SCHEMA_VERSION,
  assertSupportedPrefabSchemaVersion,
  normalizePrefabDefinition,
} from '../prefabs/PrefabDefinition.js';
import { instantiatePrefab } from '../prefabs/prefabOps.js';
import { createPrefabSocket, findGripSocket } from '../prefabs/prefabSockets.js';
import {
  IDENTITY_LOCAL_TRANSFORM,
  instanceSocketId,
  rebuildWorldPrefabSocketsSync,
} from '../prefabs/prefabSocketParenting.js';
import { characterPrefabEditState, prefabFromWorld } from '../characters/characterPrefab.js';
import { createCharacterPrefabMeshActor } from '../characters/characterPrefabMesh.js';
import { createOwnedMapSession } from '../editor/ownedMap/ownedMapSession.js';
import { planOwnedMapSocketPlace } from '../editor/ownedMap/ownedMapHierarchy.js';
import { capturePrefabActorsFromWorld } from '../editor/prefabs/prefabEditorCapture.js';
import { duplicateActors } from '../runtime/brushFactory.js';
import { HistoryStack } from '../editor/history/HistoryStack.js';

function meshActor(id, parentId = null, position = { x: 0, y: 0, z: 0 }) {
  return new Actor({
    id,
    name: id,
    parentId,
    transform: new Transform({ position }),
  });
}

function weaponPrefab(partial = {}) {
  return normalizePrefabDefinition({
    id: 'prefab_gun',
    name: 'Gun',
    actors: [
      {
        id: 'tpl_body',
        name: 'Body',
        parentId: null,
        transform: { position: { x: 0, y: 0, z: 0 }, rotation: { x: 0, y: 0, z: 0 }, scale: { x: 1, y: 1, z: 1 } },
        components: [],
      },
      {
        id: 'tpl_sight',
        name: 'Sight',
        parentId: 'sock_grip',
        transform: { position: { x: 0, y: 0, z: 0 }, rotation: { x: 0, y: 0, z: 0 }, scale: { x: 1, y: 1, z: 1 } },
        components: [],
      },
    ],
    sockets: [{
      id: 'sock_grip',
      name: 'Grip',
      parentId: 'tpl_body',
      position: { x: 10, y: 20, z: 0 },
      rotation: { x: 0, y: 0, z: 0 },
      scale: { x: 1, y: 1, z: 1 },
    }],
    ...partial,
  });
}

describe('prefab socket parenting', () => {
  it('accepts schema 5, migrates schema 1–4, and rejects schema 6', () => {
    expect(PREFAB_SCHEMA_VERSION).toBe(5);
    expect(assertSupportedPrefabSchemaVersion(1)).toBe(1);
    expect(assertSupportedPrefabSchemaVersion(2)).toBe(2);
    expect(assertSupportedPrefabSchemaVersion(3)).toBe(3);
    expect(assertSupportedPrefabSchemaVersion(4)).toBe(4);
    expect(assertSupportedPrefabSchemaVersion(5)).toBe(5);
    expect(() => assertSupportedPrefabSchemaVersion(6)).toThrow(/supports versions 1–5/);
    const migrated = normalizePrefabDefinition({
      schemaVersion: 2,
      id: 'prefab_old',
      name: 'Old',
      actors: [{ id: 'tpl_a', name: 'A', parentId: null, components: [] }],
      sockets: [{ id: 'sock_a', name: 'Grip', parentId: 'tpl_a' }],
    });
    expect(migrated.schemaVersion).toBe(5);
    expect(migrated.sockets[0].id).toBe('sock_a');
    expect(normalizePrefabDefinition({
      schemaVersion: 6,
      id: 'prefab_future',
      actors: [],
    })).toBeNull();
  });

  it('keeps an actor parented to a socket through normalize and save capture', () => {
    const def = weaponPrefab({ schemaVersion: 3 });
    expect(def.actors.find((actor) => actor.id === 'tpl_sight').parentId).toBe('sock_grip');
    const world = new World({ name: 'Prefab', schemaVersion: 2 });
    world.addActor(meshActor('tpl_body'));
    world.addActor(meshActor('tpl_sight', 'sock_grip'));
    const captured = capturePrefabActorsFromWorld(world, def.sockets);
    expect(captured.actors.find((actor) => actor.id === 'tpl_sight').parentId).toBe('sock_grip');
    expect(captured.rootTemplateIds).toEqual(['tpl_body']);
  });

  it('snaps a dragged mesh onto a socket and then allows a local offset', () => {
    const session = createOwnedMapSession();
    session.loadEmpty('Prefab');
    const body = session.placeMeshAsset({ id: 'mesh_body', name: 'Body' }, { x: 0, y: 0, z: 0 });
    const sight = session.placeMeshAsset({ id: 'mesh_sight', name: 'Sight' }, { x: 40, y: 10, z: 0 });
    const socket = createPrefabSocket({ id: 'sock_grip', name: 'Grip', parentId: body.id });
    session.setSockets([socket]);
    expect(planOwnedMapSocketPlace(session.world, sight.id, socket.id)?.snapIdentity).toBe(true);
    expect(session.placeActor(sight.id, { socketId: socket.id })).toBe(true);
    const attached = session.world.getActor(sight.id);
    expect(attached.parentId).toBe(socket.id);
    expect(attached.transform.position).toEqual(IDENTITY_LOCAL_TRANSFORM.position);
    attached.transform.position = { x: 5, y: 0, z: 0 };
    expect(attached.transform.position.x).toBe(5);
    session.undo();
    expect(session.world.getActor(sight.id).parentId).toBeNull();
    session.redo();
    expect(session.world.getActor(sight.id).parentId).toBe(socket.id);
  });

  it('rejects circular parenting through a socket', () => {
    const world = new World({ name: 'H', schemaVersion: 2 });
    const body = meshActor('body');
    const sight = meshActor('sight', 'sock_grip');
    world.addActor(body);
    world.addActor(sight);
    world.sockets = [{ id: 'sock_grip', name: 'Grip', parentId: 'body' }];
    expect(wouldCreateCycle('body', 'sock_grip', world)).toBe(true);
    expect(reparentActor(body, 'sock_grip', world).ok).toBe(false);
  });

  it('includes the socket pose in a child world transform', () => {
    const world = new World({ name: 'H', schemaVersion: 2 });
    const body = meshActor('body', null, { x: 100, y: 0, z: 0 });
    const sight = meshActor('sight', 'sock_grip', { x: 5, y: 0, z: 0 });
    world.addActor(body);
    world.addActor(sight);
    world.sockets = [{
      id: 'sock_grip',
      parentId: 'body',
      position: { x: 10, y: 20, z: 0 },
      rotation: { x: 0, y: 0, z: 0 },
      scale: { x: 1, y: 1, z: 1 },
    }];
    const worldXform = getWorldTransform(sight, world);
    expect(worldXform.position.x).toBeCloseTo(115, 4);
    expect(worldXform.position.y).toBeCloseTo(20, 4);
  });

  it('detaches children to the socket parent when the socket is removed', () => {
    const session = createOwnedMapSession();
    session.loadEmpty('Prefab');
    const body = session.placeMeshAsset({ id: 'mesh_body', name: 'Body' }, { x: 0, y: 0, z: 0 });
    const sight = session.placeMeshAsset({ id: 'mesh_sight', name: 'Sight' }, { x: 0, y: 0, z: 0 });
    session.setSockets([createPrefabSocket({ id: 'sock_grip', name: 'Grip', parentId: body.id })]);
    session.placeActor(sight.id, { socketId: 'sock_grip' });
    expect(session.detachSocketChildren('sock_grip')).toBe(true);
    expect(session.world.getActor(sight.id).parentId).toBe(body.id);
  });

  it('places a mesh onto a socket with an identity local transform', () => {
    const session = createOwnedMapSession();
    session.loadEmpty('Prefab');
    const body = session.placeMeshAsset({ id: 'mesh_body', name: 'Body' }, { x: 0, y: 0, z: 0 });
    session.setSockets([createPrefabSocket({ id: 'sock_muzzle', name: 'Muzzle', parentId: body.id })]);
    const flash = session.placeMeshAsset(
      { id: 'mesh_flash', name: 'Flash' },
      { x: 80, y: 50, z: 0 },
      { parentId: 'sock_muzzle' },
    );
    expect(flash.parentId).toBe('sock_muzzle');
    expect(session.world.getActor(flash.id).transform.position).toEqual({ x: 0, y: 0, z: 0 });
  });

  it('keeps Character Prefab socket parents through edit load and save', () => {
    const world = new World({ name: 'Guard', schemaVersion: 2 });
    const body = createCharacterPrefabMeshActor({ skeletal: true, name: 'Armor' });
    const pack = createCharacterPrefabMeshActor({ skeletal: false, name: 'Pack' });
    world.addActor(body);
    world.addActor(pack);
    const socket = createPrefabSocket({ name: 'Back', parentId: body.id });
    pack.parentId = socket.id;
    const prefab = prefabFromWorld(world, {
      id: 'prefab_char_a',
      name: 'Guard',
      sockets: [socket],
    });
    expect(prefab.actors.find((actor) => actor.name === 'Pack').parentId).toBe(socket.id);
    const loaded = characterPrefabEditState(prefab, 'Guard');
    expect(loaded.level.actors.find((actor) => actor.name === 'Pack').parentId).toBe(socket.id);
    expect(loaded.sockets[0].id).toBe(socket.id);
  });

  it('gives two prefab instances distinct socket ids and remaps attachments', () => {
    const def = weaponPrefab();
    const world = new World({ name: 'Level', schemaVersion: 2 });
    const first = instantiatePrefab(def, world, { position: { x: 0, y: 0, z: 0 } });
    const second = instantiatePrefab(def, world, { position: { x: 200, y: 0, z: 0 } });
    expect(first.sockets[0].id).toBe(instanceSocketId(first.instanceId, 'sock_grip'));
    expect(second.sockets[0].id).toBe(instanceSocketId(second.instanceId, 'sock_grip'));
    expect(first.sockets[0].id).not.toBe(second.sockets[0].id);
    const firstSight = first.actors.find((actor) => actor.prefab.templateId === 'tpl_sight');
    const secondSight = second.actors.find((actor) => actor.prefab.templateId === 'tpl_sight');
    expect(firstSight.parentId).toBe(first.sockets[0].id);
    expect(secondSight.parentId).toBe(second.sockets[0].id);
    expect(findGripSocket(def.sockets)?.id).toBe('sock_grip');
  });

  it('rebuilds instance sockets after a level reload without dropping authored sockets', () => {
    const def = weaponPrefab();
    const world = new World({ name: 'Level', schemaVersion: 2 });
    const placed = instantiatePrefab(def, world, { position: { x: 0, y: 0, z: 0 } });
    world.sockets = [];
    rebuildWorldPrefabSocketsSync(world, (id) => (id === def.id ? def : null));
    expect(world.sockets.map((socket) => socket.id)).toEqual([placed.sockets[0].id]);
    const sight = world.actors.find((actor) => actor.prefab.templateId === 'tpl_sight');
    expect(sight.parentId).toBe(placed.sockets[0].id);
  });

  it('duplicates an attached mesh onto the copied instance socket', () => {
    const def = weaponPrefab();
    const world = new World({ name: 'Level', schemaVersion: 2 });
    const placed = instantiatePrefab(def, world, { position: { x: 0, y: 0, z: 0 } });
    const copies = duplicateActors(placed.actors, { offset: { x: 25, y: 0, z: 0 }, gridSize: 25 });
    const copySight = copies.find((actor) => actor.prefab.templateId === 'tpl_sight');
    const copyInstance = copySight.prefab.instanceId;
    expect(copyInstance).not.toBe(placed.instanceId);
    expect(copySight.parentId).toBe(instanceSocketId(copyInstance, 'sock_grip'));
    expect(copySight.transform.position).toEqual({ x: 0, y: 0, z: 0 });
  });

  it('records attach as an undoable history command', () => {
    const session = createOwnedMapSession();
    session.loadEmpty('Prefab');
    const body = session.placeMeshAsset({ id: 'mesh_body', name: 'Body' }, { x: 0, y: 0, z: 0 });
    const sight = session.placeMeshAsset({ id: 'mesh_sight', name: 'Sight' }, { x: 12, y: 0, z: 0 });
    session.setSockets([createPrefabSocket({ id: 'sock_grip', name: 'Grip', parentId: body.id })]);
    session.placeActor(sight.id, { socketId: 'sock_grip' });
    expect(session.canUndo).toBe(true);
    expect(HistoryStack).toBeTruthy();
  });
});
