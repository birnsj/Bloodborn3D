import { describe, expect, it } from 'vitest';
import { World } from '../core/World.js';
import { Actor } from '../core/Actor.js';
import { Transform } from '../core/Transform.js';
import { deserializeLevel, validateLevelData } from '../serialization/LevelDeserializer.js';
import {
  LEVEL_SCHEMA_VERSION,
  serializeLevel,
} from '../serialization/LevelSerializer.js';
import { instantiatePrefab } from '../prefabs/prefabOps.js';
import { normalizePrefabDefinition } from '../prefabs/PrefabDefinition.js';
import { rebuildWorldPrefabSocketsSync } from '../prefabs/prefabSocketParenting.js';
import { characterPrefabEditState } from '../characters/characterPrefab.js';
import { createOwnedMapSession } from '../editor/ownedMap/ownedMapSession.js';
import { createCharacterPrefabMeshActor } from '../characters/characterPrefabMesh.js';
import { createPrefabSocket } from '../prefabs/prefabSockets.js';

function actorJson(id, parentId = null, extra = {}) {
  return {
    id,
    name: id,
    parentId,
    transform: {
      position: { x: 0, y: 0, z: 0 },
      rotation: { x: 0, y: 0, z: 0 },
      scale: { x: 1, y: 1, z: 1 },
    },
    components: [],
    ...extra,
  };
}

function socketJson(id, parentId, extra = {}) {
  return {
    id,
    name: extra.name || id,
    parentId,
    position: extra.position || { x: 80, y: 50, z: 0 },
    rotation: extra.rotation || { x: 0, y: 0, z: 0 },
    scale: extra.scale || { x: 1, y: 1, z: 1 },
    ...(extra.instanceId ? { instanceId: extra.instanceId, templateId: extra.templateId || id } : {}),
  };
}

function levelWithSockets({ actors, sockets, schemaVersion = 2 }) {
  return {
    schemaVersion,
    name: 'Socket Level',
    actors,
    sockets,
  };
}

function gunPrefab(partial = {}) {
  return normalizePrefabDefinition({
    id: 'prefab_gun',
    name: 'Gun',
    actors: [
      actorJson('tpl_body'),
      {
        ...actorJson('tpl_sight', 'sock_grip'),
        transform: {
          position: { x: 0, y: 0, z: 0 },
          rotation: { x: 0, y: 0, z: 0 },
          scale: { x: 0.25, y: 0.25, z: 0.25 },
        },
      },
    ],
    sockets: [socketJson('sock_grip', 'tpl_body', { name: 'Grip' })],
    ...partial,
  });
}

describe('prefab socket serialization', () => {
  it('loads an actor parented to a socket and keeps that parent', () => {
    const data = levelWithSockets({
      actors: [actorJson('root'), actorJson('sight', 'sock_grip')],
      sockets: [socketJson('sock_grip', 'root')],
    });
    const world = deserializeLevel(data);
    expect(world.getActor('sight').parentId).toBe('sock_grip');
    expect(world.sockets.map((socket) => socket.id)).toEqual(['sock_grip']);
  });

  it('round-trips sockets and socket parents through serializeLevel', () => {
    const world = new World({ name: 'Level', schemaVersion: 2 });
    world.addActor(new Actor({ id: 'root', name: 'Root', transform: new Transform() }));
    world.addActor(new Actor({
      id: 'sight',
      name: 'Sight',
      parentId: 'sock_grip',
      transform: new Transform(),
    }));
    world.sockets = [socketJson('sock_grip', 'root')];
    const saved = serializeLevel(world);
    expect(saved.sockets).toHaveLength(1);
    expect(saved.actors.find((actor) => actor.id === 'sight').parentId).toBe('sock_grip');
    const loaded = deserializeLevel(saved);
    expect(loaded.getActor('sight').parentId).toBe('sock_grip');
    expect(loaded.sockets[0].position).toEqual({ x: 80, y: 50, z: 0 });
  });

  it('does not bump the level schema just because sockets are present', () => {
    const world = deserializeLevel(levelWithSockets({
      actors: [actorJson('root'), actorJson('sight', 'sock_grip')],
      sockets: [socketJson('sock_grip', 'root')],
    }));
    expect(serializeLevel(world).schemaVersion).toBe(2);
    expect(LEVEL_SCHEMA_VERSION).toBe(3);
  });

  it('reopens Prefab Editor actors whose parent is a socket', () => {
    const session = createOwnedMapSession();
    const sockets = [socketJson('sock_grip', 'tpl_body')];
    session.loadActors(
      [actorJson('tpl_body'), actorJson('tpl_sight', 'sock_grip')],
      'Prefab',
      sockets,
    );
    expect(session.world.getActor('tpl_sight').parentId).toBe('sock_grip');
    expect(session.world.sockets[0].id).toBe('sock_grip');
  });

  it('loads a root socket with no parent and an actor parented to it', () => {
    const data = levelWithSockets({
      actors: [actorJson('pack', 'sock_root')],
      sockets: [socketJson('sock_root', null)],
    });
    const world = deserializeLevel(data);
    expect(world.sockets[0].parentId).toBeNull();
    expect(world.getActor('pack').parentId).toBe('sock_root');
  });

  it('reopens a Character Prefab with a root socket and a socket-parented mesh', () => {
    const world = new World({ name: 'Guard', schemaVersion: 2 });
    const pack = createCharacterPrefabMeshActor({ skeletal: false, name: 'Pack' });
    world.addActor(pack);
    const socket = createPrefabSocket({ id: 'sock_root', name: 'Socket', parentId: null });
    pack.parentId = socket.id;
    const prefab = normalizePrefabDefinition({
      id: 'prefab_char_root',
      name: 'Guard',
      actors: [pack.toJSON()],
      sockets: [socket],
    });
    const loaded = characterPrefabEditState(prefab, 'Guard');
    const session = createOwnedMapSession();
    session.load({ ...loaded.level, sockets: loaded.sockets });
    const packActor = session.world.actors.find((actor) => actor.name === 'Pack');
    expect(session.world.sockets[0].parentId).toBeNull();
    expect(packActor.parentId).toBe(loaded.sockets[0].id);
  });

  it('reopens a Character Prefab with a socket-parented mesh', () => {
    const world = new World({ name: 'Guard', schemaVersion: 2 });
    const body = createCharacterPrefabMeshActor({ skeletal: true, name: 'Armor' });
    const pack = createCharacterPrefabMeshActor({ skeletal: false, name: 'Pack' });
    world.addActor(body);
    world.addActor(pack);
    const socket = createPrefabSocket({ id: 'sock_back', name: 'Back', parentId: body.id });
    pack.parentId = socket.id;
    const prefab = normalizePrefabDefinition({
      id: 'prefab_char_a',
      name: 'Guard',
      actors: [body.toJSON(), pack.toJSON()],
      sockets: [socket],
    });
    const loaded = characterPrefabEditState(prefab, 'Guard');
    const session = createOwnedMapSession();
    session.load({ ...loaded.level, sockets: loaded.sockets });
    const packActor = session.world.actors.find((actor) => actor.name === 'Pack');
    expect(packActor.parentId).toBe(loaded.sockets[0].id);
    expect(session.world.sockets[0].id).toBe(loaded.sockets[0].id);
  });

  it('keeps remapped instance socket parents after save and reopen', () => {
    const def = gunPrefab();
    const world = new World({ name: 'Level', schemaVersion: 2 });
    const first = instantiatePrefab(def, world, { position: { x: 0, y: 0, z: 0 } });
    const second = instantiatePrefab(def, world, { position: { x: 200, y: 0, z: 0 } });
    const saved = serializeLevel(world);
    const loaded = deserializeLevel(saved);
    const firstSight = loaded.actors.find((actor) => (
      actor.prefab?.instanceId === first.instanceId && actor.prefab?.templateId === 'tpl_sight'
    ));
    const secondSight = loaded.actors.find((actor) => (
      actor.prefab?.instanceId === second.instanceId && actor.prefab?.templateId === 'tpl_sight'
    ));
    expect(firstSight.parentId).toBe(first.sockets[0].id);
    expect(secondSight.parentId).toBe(second.sockets[0].id);
    expect(firstSight.parentId).not.toBe(secondSight.parentId);
    expect(loaded.sockets.map((socket) => socket.id).sort()).toEqual(
      [first.sockets[0].id, second.sockets[0].id].sort(),
    );
  });

  it('rejects a socket id that collides with an actor id', () => {
    expect(() => validateLevelData(levelWithSockets({
      actors: [actorJson('root')],
      sockets: [socketJson('root', 'root')],
    }))).toThrow(/duplicate|collid/i);
  });

  it('rejects duplicate socket ids', () => {
    expect(() => validateLevelData(levelWithSockets({
      actors: [actorJson('root')],
      sockets: [socketJson('sock_a', 'root'), socketJson('sock_a', 'root')],
    }))).toThrow(/duplicate/i);
  });

  it('rejects a socket whose parent is missing or is another socket', () => {
    expect(() => validateLevelData(levelWithSockets({
      actors: [actorJson('root')],
      sockets: [socketJson('sock_a', 'missing')],
    }))).toThrow(/parent/i);
    expect(() => validateLevelData(levelWithSockets({
      actors: [actorJson('root')],
      sockets: [socketJson('sock_a', 'root'), socketJson('sock_b', 'sock_a')],
    }))).toThrow(/parent/i);
  });

  it('rejects a mixed actor and socket cycle', () => {
    expect(() => validateLevelData(levelWithSockets({
      actors: [actorJson('root', 'sock_a'), actorJson('child', 'root')],
      sockets: [socketJson('sock_a', 'child')],
    }))).toThrow(/circular/i);
  });

  it('still rejects a parent that names neither an actor nor a socket', () => {
    expect(() => validateLevelData(levelWithSockets({
      actors: [actorJson('root'), actorJson('sight', 'sock_missing')],
      sockets: [socketJson('sock_grip', 'root')],
    }))).toThrow(/missing parent sock_missing/);
  });

  it('lets the source Prefab replace a stale serialized instance socket pose', () => {
    const def = gunPrefab();
    const world = new World({ name: 'Level', schemaVersion: 2 });
    const placed = instantiatePrefab(def, world, { position: { x: 0, y: 0, z: 0 } });
    const saved = serializeLevel(world);
    saved.sockets[0].position = { x: 1, y: 2, z: 3 };
    const loaded = deserializeLevel(saved);
    expect(loaded.sockets[0].position).toEqual({ x: 1, y: 2, z: 3 });
    rebuildWorldPrefabSocketsSync(loaded, (id) => (id === def.id ? def : null));
    const rebuilt = loaded.sockets.find((socket) => socket.id === placed.sockets[0].id);
    expect(rebuilt.position).toEqual({ x: 80, y: 50, z: 0 });
    const sight = loaded.actors.find((actor) => actor.prefab?.templateId === 'tpl_sight');
    expect(sight.parentId).toBe(placed.sockets[0].id);
  });

  it('restores sockets and socket parents from a Play snapshot', () => {
    const world = deserializeLevel(levelWithSockets({
      actors: [actorJson('root'), actorJson('sight', 'sock_grip')],
      sockets: [socketJson('sock_grip', 'root')],
    }));
    const snapshot = serializeLevel(world);
    world.sockets = [];
    world.getActor('sight').parentId = 'root';
    const restored = deserializeLevel(snapshot, { validateGeometry: false });
    expect(restored.sockets[0].id).toBe('sock_grip');
    expect(restored.getActor('sight').parentId).toBe('sock_grip');
  });
});
