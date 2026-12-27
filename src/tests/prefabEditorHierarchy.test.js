import { describe, expect, it } from 'vitest';
import { createOwnedMapSession } from '../editor/ownedMap/ownedMapSession.js';
import {
  planOwnedMapActorPlace,
  visibleOwnedMapActorIds,
} from '../editor/ownedMap/ownedMapHierarchy.js';
import { LIST_DROP_INTO } from '../editor/dnd/listDropEdge.js';

describe('prefab editor hierarchy', () => {
  it('adds a folder under the selected actor and keeps it selected', () => {
    const session = createOwnedMapSession();
    session.loadEmpty('Prefab');
    const mesh = session.placeMeshAsset({ id: 'mesh_a', name: 'Crate' }, { x: 0, y: 50, z: 0 });
    const folder = session.addFolder({ name: 'Guns', parentId: mesh.id });
    expect(session.world.getActor(folder.id)?.parentId).toBe(mesh.id);
    expect(session.selectedActorIds).toEqual([folder.id]);
    expect(session.world.getActor(folder.id)?.getComponent('Cell')).toBeTruthy();
  });

  it('reparents an actor under a folder and can unparent it', () => {
    const session = createOwnedMapSession();
    session.loadEmpty('Prefab');
    const folder = session.addFolder({ name: 'Guns' });
    const mesh = session.placeMeshAsset({ id: 'mesh_a', name: 'Crate' }, { x: 0, y: 50, z: 0 });
    expect(session.reparentActorTo(mesh.id, folder.id)).toBe(true);
    expect(session.world.getActor(mesh.id).parentId).toBe(folder.id);
    expect(session.reparentActorTo(mesh.id, null)).toBe(true);
    expect(session.world.getActor(mesh.id).parentId).toBeNull();
  });

  it('nests a dragged actor into a folder', () => {
    const session = createOwnedMapSession();
    session.loadEmpty('Prefab');
    const folder = session.addFolder({ name: 'Guns' });
    const mesh = session.placeMeshAsset({ id: 'mesh_a', name: 'Crate' }, { x: 0, y: 50, z: 0 });
    const plan = planOwnedMapActorPlace(session.world, mesh.id, {
      targetId: folder.id,
      edge: LIST_DROP_INTO,
    });
    expect(plan.parentId).toBe(folder.id);
    expect(session.placeActor(mesh.id, { targetId: folder.id, edge: LIST_DROP_INTO })).toBe(true);
    expect(session.world.getActor(mesh.id).parentId).toBe(folder.id);
  });

  it('keeps matching actors and their parents in hierarchy search', () => {
    const session = createOwnedMapSession();
    session.loadEmpty('Prefab');
    const folder = session.addFolder({ name: 'Guns' });
    const mesh = session.placeMeshAsset({ id: 'mesh_a', name: 'Pistol Mesh' }, { x: 0, y: 50, z: 0 });
    session.reparentActorTo(mesh.id, folder.id);
    const ids = visibleOwnedMapActorIds(session.world, 'pistol');
    expect([...ids].sort()).toEqual([folder.id, mesh.id].sort());
    expect(visibleOwnedMapActorIds(session.world, '')).toBeNull();
  });

  it('undo restores a hierarchy reparent', () => {
    const session = createOwnedMapSession();
    session.loadEmpty('Prefab');
    const folder = session.addFolder({ name: 'Guns' });
    const mesh = session.placeMeshAsset({ id: 'mesh_a', name: 'Crate' }, { x: 0, y: 50, z: 0 });
    session.reparentActorTo(mesh.id, folder.id);
    session.undo();
    expect(session.world.getActor(mesh.id).parentId).toBeNull();
  });
});
