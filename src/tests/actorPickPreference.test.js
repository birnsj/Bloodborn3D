import { describe, expect, it } from 'vitest';
import {
  findSubtractBrushOwningPoint,
  isPickMeshHierarchyVisible,
  resolveActorIdFromWorldHits,
} from '../runtime/sceneView/actorPickPreference.js';
import { Actor } from '../core/Actor.js';
import { Transform } from '../core/Transform.js';
import { World } from '../core/World.js';
import { BrushComponent } from '../components/BrushComponent.js';

describe('resolveActorIdFromWorldHits', () => {
  it('default prefers the subtract cutter brush over World Solid', () => {
    const id = resolveActorIdFromWorldHits([
      { actorId: 'cutter', distance: 1.0, editorOnly: true, brushOperation: 'subtract' },
      { actorId: 'world-solid', distance: 1.02, editorOnly: false, tags: ['world-solid'] },
    ]);
    expect(id).toBe('cutter');
  });

  it('Alt / preferWorldSolid selects the substrate instead', () => {
    const id = resolveActorIdFromWorldHits([
      { actorId: 'cutter', distance: 1.0, editorOnly: true, brushOperation: 'subtract' },
      { actorId: 'world-solid', distance: 1.02, editorOnly: false, tags: ['world-solid'] },
    ], { preferWorldSolid: true });
    expect(id).toBe('world-solid');
  });

  it('prefers a room cutter along the ray when nearest is World Solid', () => {
    const id = resolveActorIdFromWorldHits([
      { actorId: 'world-solid', distance: 1.0, editorOnly: false, tags: ['world-solid'], worldSolid: true },
      { actorId: 'room-cutter', distance: 5.0, editorOnly: true, brushOperation: 'subtract' },
    ]);
    expect(id).toBe('room-cutter');
  });

  it('does not steal additive brushes when nearest is not World Solid', () => {
    const id = resolveActorIdFromWorldHits([
      { actorId: 'pillar', distance: 1.0, editorOnly: false, tags: ['box'] },
      { actorId: 'room-cutter', distance: 5.0, editorOnly: true, brushOperation: 'subtract' },
    ]);
    expect(id).toBe('pillar');
  });

  it('never selects World Solid on default click when no cutter is on the ray', () => {
    const id = resolveActorIdFromWorldHits([
      { actorId: 'world-solid', distance: 1.0, editorOnly: false, tags: ['world-solid'], worldSolid: true },
    ]);
    expect(id).toBe(null);
  });

  it('uses spatial room ownership when World Solid is hit and fills miss the ray', () => {
    const world = new World({ name: 'own', schemaVersion: 2, mapMode: 'subtractive' });
    const solid = new Actor({ id: 'ws', name: 'World Solid', tags: ['world-solid'] });
    solid.addComponent(new BrushComponent({ size: { x: 2000, y: 400, z: 2000 }, operation: 'add' }));
    const room = new Actor({
      id: 'room-1',
      name: 'Room',
      transform: new Transform({ position: { x: 0, y: 150, z: 0 } }),
    });
    room.addComponent(new BrushComponent({
      size: { x: 200, y: 300, z: 200 },
      operation: 'subtract',
      collidable: false,
    }));
    world.addActor(solid);
    world.addActor(room);

    const id = resolveActorIdFromWorldHits([
      {
        actorId: 'ws',
        distance: 1.0,
        editorOnly: false,
        worldSolid: true,
        tags: ['world-solid'],
        point: { x: 0, y: 150, z: 100 },
        normal: { x: 0, y: 0, z: -1 },
      },
    ], { world });
    expect(id).toBe('room-1');
  });

  it('still prefers light pick proxies by default (left-click)', () => {
    const id = resolveActorIdFromWorldHits([
      { actorId: 'wall', distance: 1.0, editorOnly: false },
      { actorId: 'lamp', distance: 2.0, editorOnly: true, lightPickProxy: true },
    ]);
    expect(id).toBe('lamp');
  });

  it('can ignore light proxies for face right-click', () => {
    const id = resolveActorIdFromWorldHits([
      { actorId: 'wall', distance: 2.0, editorOnly: false },
      { actorId: 'lamp', distance: 6.0, editorOnly: true, lightPickProxy: true },
    ], { preferLightProxy: false });
    expect(id).toBe('wall');
  });

  it('skips hits with no actorId', () => {
    const id = resolveActorIdFromWorldHits([
      { actorId: null, distance: 0.5, editorOnly: false },
      { actorId: 'brush', distance: 1.0, editorOnly: false },
    ]);
    expect(id).toBe('brush');
  });
});

describe('findSubtractBrushOwningPoint', () => {
  it('returns the largest subtract brush containing the probe (room over doorway)', () => {
    const world = new World({ name: 'own2', schemaVersion: 2, mapMode: 'subtractive' });
    const hall = new Actor({
      id: 'hall',
      transform: new Transform({ position: { x: 0, y: 150, z: 0 } }),
    });
    hall.addComponent(new BrushComponent({
      size: { x: 400, y: 300, z: 400 },
      operation: 'subtract',
    }));
    const doorway = new Actor({
      id: 'doorway',
      transform: new Transform({ position: { x: 0, y: 150, z: 0 } }),
    });
    doorway.addComponent(new BrushComponent({
      size: { x: 100, y: 300, z: 100 },
      operation: 'subtract',
    }));
    world.addActor(hall);
    world.addActor(doorway);
    expect(findSubtractBrushOwningPoint(world, { x: 0, y: 150, z: 0 })).toBe('hall');
  });

  it('prefers the larger coplanar cutter fill over a nested doorway on the ray', () => {
    const world = new World({ name: 'ray', schemaVersion: 2, mapMode: 'subtractive' });
    const room = new Actor({ id: 'room' });
    room.addComponent(new BrushComponent({
      size: { x: 400, y: 300, z: 400 },
      operation: 'subtract',
    }));
    const door = new Actor({ id: 'door' });
    door.addComponent(new BrushComponent({
      size: { x: 80, y: 220, z: 40 },
      operation: 'subtract',
    }));
    world.addActor(room);
    world.addActor(door);

    const id = resolveActorIdFromWorldHits([
      { actorId: 'door', distance: 1.0, editorOnly: true, brushOperation: 'subtract' },
      { actorId: 'room', distance: 1.02, editorOnly: true, brushOperation: 'subtract' },
      { actorId: 'ws', distance: 1.03, editorOnly: false, worldSolid: true, tags: ['world-solid'] },
    ], { world });
    expect(id).toBe('room');
  });
});

describe('isPickMeshHierarchyVisible', () => {
  it('requires every ancestor to be visible', () => {
    const root = { visible: true, parent: null };
    const mid = { visible: false, parent: root };
    const leaf = { visible: true, parent: mid };
    expect(isPickMeshHierarchyVisible(leaf)).toBe(false);
    mid.visible = true;
    expect(isPickMeshHierarchyVisible(leaf)).toBe(true);
  });
});

describe('hidden subtract fill picking', () => {
  it('pickWorldHits still hits invisible subtract fills in edit mode', async () => {
    const THREE = await import('three');
    const { PickingMethods } = await import('../runtime/sceneView/picking.js');
    const scene = new THREE.Group();
    const solid = new THREE.Mesh(
      new THREE.BoxGeometry(10, 10, 10),
      new THREE.MeshBasicMaterial(),
    );
    solid.position.set(0, 0, -8);
    solid.userData = { pickable: true, actorId: 'world-solid' };
    const fill = new THREE.Mesh(
      new THREE.BoxGeometry(4, 4, 4),
      new THREE.MeshBasicMaterial(),
    );
    fill.position.set(0, 0, -3);
    fill.visible = false;
    fill.userData = {
      pickable: true,
      actorId: 'cutter',
      editorOnly: true,
      brushOperation: 'subtract',
    };
    scene.add(solid, fill);
    scene.updateMatrixWorld(true);

    const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 100);
    camera.position.set(0, 0, 0);
    camera.lookAt(0, 0, -1);

    const fake = Object.create(PickingMethods.prototype);
    fake.root = scene;
    fake.editMode = true;
    fake.gameView = false;
    fake.world = null;
    fake._actorMeshes = new Map([
      ['world-solid', { actor: { id: 'world-solid', tags: ['world-solid'], components: [], getComponent: () => null } }],
      ['cutter', { actor: { id: 'cutter', tags: [], components: [], getComponent: () => null } }],
    ]);
    fake._isActorEditorVisible = () => true;
    fake._isActorEditorLocked = () => false;
    fake.getRaycaster = () => {
      const r = new THREE.Raycaster();
      r.set(camera.position, new THREE.Vector3(0, 0, -1));
      return r;
    };

    const hits = fake.pickWorldHits(0, 0, camera);
    expect(hits.some((h) => h.actorId === 'cutter')).toBe(true);
    expect(fake.pickActorId(0, 0, camera)).toBe('cutter');
  });
});
