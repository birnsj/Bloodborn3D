import { describe, expect, it } from 'vitest';
import { createOwnedMapSession } from '../editor/ownedMap/ownedMapSession.js';
import { createPrefabSocket } from '../prefabs/prefabSockets.js';

function setupAttached() {
  const session = createOwnedMapSession();
  session.loadEmpty('Prefab');
  const body = session.placeMeshAsset({ id: 'mesh_body', name: 'Body' }, { x: 0, y: 0, z: 0 });
  const sight = session.placeMeshAsset({ id: 'mesh_sight', name: 'Sight' }, { x: 0, y: 0, z: 0 });
  const nested = session.placeMeshAsset({ id: 'mesh_nested', name: 'Nested' }, { x: 50, y: 0, z: 0 });
  session.reparentActorTo(nested.id, sight.id);
  const socket = createPrefabSocket({
    id: 'sock_grip',
    name: 'Grip',
    parentId: body.id,
    position: { x: 80, y: 50, z: 0 },
  });
  session.commitSockets([socket]);
  session.placeActor(sight.id, { socketId: socket.id });
  session.markSaved();
  return { session, body, sight, nested, socket };
}

describe('prefab socket history', () => {
  it('undoes an interleaved socket edit before the earlier actor edit', () => {
    const { session, nested, socket } = setupAttached();
    const before = session.world.getActor(nested.id).transform.toJSON();
    const after = structuredClone(before);
    after.position.x = 70;
    session.commitTransforms([{ actorId: nested.id, before, after }]);
    session.commitSockets([{ ...socket, position: { x: 80, y: 90, z: 0 } }]);

    session.undo();
    expect(session.world.sockets[0].position.y).toBe(50);
    expect(session.world.getActor(nested.id).transform.position.x).toBe(70);

    session.undo();
    expect(session.world.getActor(nested.id).transform.position.x).toBe(50);
    expect(session.world.sockets[0].position.y).toBe(50);

    session.redo();
    expect(session.world.getActor(nested.id).transform.position.x).toBe(70);
    session.redo();
    expect(session.world.sockets[0].position.y).toBe(90);
  });

  it('treats socket delete and child reparenting as one undo step', () => {
    const { session, body, sight, nested, socket } = setupAttached();
    session.removeSocket(socket.id);
    expect(session.world.sockets).toEqual([]);
    expect(session.world.getActor(sight.id).parentId).toBe(body.id);
    expect(session.world.getActor(nested.id).parentId).toBe(sight.id);

    session.undo();
    expect(session.world.sockets.map((entry) => entry.id)).toEqual([socket.id]);
    expect(session.world.getActor(sight.id).parentId).toBe(socket.id);
    expect(session.world.getActor(nested.id).parentId).toBe(sight.id);
    expect(session.world.actors.map((actor) => actor.name).sort()).toEqual(['Body', 'Nested', 'Sight']);
  });

  it('records one history entry for a socket pose edit', () => {
    const { session, socket } = setupAttached();
    const undoDepth = () => {
      let n = 0;
      while (session.canUndo) {
        session.undo();
        n += 1;
      }
      return n;
    };
    session.commitSockets([{ ...socket, position: { x: 80, y: 90, z: 0 } }]);
    expect(session.canUndo).toBe(true);
    session.undo();
    expect(session.world.sockets[0].position.y).toBe(50);
    expect(session.canUndo).toBe(true);
    expect(undoDepth()).toBeGreaterThan(0);
  });

  it('marks the session dirty after a socket-only edit', () => {
    const { session, socket } = setupAttached();
    expect(session.isDirty()).toBe(false);
    session.commitSockets([{ ...socket, name: 'Muzzle' }]);
    expect(session.isDirty()).toBe(true);
  });

  it('does not record history when sockets are assigned for load', () => {
    const session = createOwnedMapSession();
    session.loadEmpty('Prefab');
    session.setSockets([createPrefabSocket({ id: 'sock_grip', name: 'Grip', parentId: null })]);
    expect(session.canUndo).toBe(false);
    expect(session.world.sockets[0].id).toBe('sock_grip');
  });
});
