/**
 * Level Show → Collision draws the same static Rapier colliders Play builds.
 */
import { describe, expect, it } from 'vitest';
import { World } from '../core/World.js';
import { Actor } from '../core/Actor.js';
import { Transform } from '../core/Transform.js';
import { StaticMeshComponent } from '../components/StaticMeshComponent.js';
import { createBrushFromBounds } from '../editor/brushFactory.js';
import { PhysicsWorld, ensureRapier } from '../runtime/PhysicsWorld.js';
import { createColliderDebugGroup, createColliderDebugObject } from '../runtime/physics/colliderDebugDraw.js';
import { LevelCollisionOverlayMethods, actorAffectsColliders, overlaySnapshotsForWorld } from '../runtime/sceneView/levelCollisionOverlay.js';

describe('level collision overlay', () => {
  it('snapshots a floor brush as a Rapier cuboid and draws a matching wireframe', async () => {
    await ensureRapier();
    const world = new World({ name: 'CollisionOverlay', schemaVersion: 2 });
    const floor = createBrushFromBounds({
      kind: 'box',
      min: { x: -200, y: -20, z: -200 },
      max: { x: 200, y: 0, z: 200 },
      gridSize: 25,
      name: 'Floor',
      operation: 'add',
    });
    floor.id = 'floor';
    world.addActor(floor);

    const physics = new PhysicsWorld();
    await physics.init();
    physics.buildFromWorld(world);
    const snaps = physics.exportStaticColliderSnapshots();
    physics.dispose();

    expect(snaps).toHaveLength(1);
    expect(snaps[0].shape).toBe('cuboid');
    expect(snaps[0].actorId).toBe('floor');
    expect(snaps[0].halfExtents.x).toBeGreaterThan(1);
    expect(snaps[0].halfExtents.y).toBeGreaterThan(0.05);

    const mesh = createColliderDebugObject(snaps[0]);
    expect(mesh.userData.bbCollisionHelper).toBe(true);
    expect(mesh.userData.editorOnly).toBe(true);
    expect(mesh.geometry.parameters.width).toBeCloseTo(snaps[0].halfExtents.x * 2, 5);
    expect(mesh.geometry.parameters.height).toBeCloseTo(snaps[0].halfExtents.y * 2, 5);
    mesh.geometry.dispose();
    mesh.material.dispose();
  });

  it('keeps subtract cutters out of the Play collider set', async () => {
    await ensureRapier();
    const world = new World({ name: 'SubtractNoCollider', schemaVersion: 2 });
    const cutter = createBrushFromBounds({
      kind: 'box',
      min: { x: -50, y: 0, z: -50 },
      max: { x: 50, y: 100, z: 50 },
      gridSize: 25,
      name: 'Cutter',
      operation: 'subtract',
    });
    world.addActor(cutter);
    const physics = new PhysicsWorld();
    await physics.init();
    physics.buildFromWorld(world);
    expect(physics.exportStaticColliderSnapshots()).toEqual([]);
    physics.dispose();
  });

  it('draws a mesh collider only when that mesh opts into Show collision helper', () => {
    const world = new World({ name: 'MeshHelper', schemaVersion: 2 });
    world.addActor(new Actor({
      id: 'crate',
      transform: new Transform(),
      components: [new StaticMeshComponent({
        assetId: 'mesh_crate',
        collidable: true,
        collisionType: 'box',
        showCollision: false,
      })],
    }));
    const snap = {
      shape: 'cuboid',
      actorId: 'crate',
      halfExtents: { x: 0.5, y: 0.5, z: 0.5 },
      translation: { x: 0, y: 0.5, z: 0 },
      rotation: { x: 0, y: 0, z: 0, w: 1 },
    };
    expect(overlaySnapshotsForWorld(world, [snap])).toEqual([]);
    world.getActor('crate').getComponent('StaticMesh').showCollision = true;
    expect(overlaySnapshotsForWorld(world, [snap])).toHaveLength(1);
    const group = createColliderDebugGroup([snap]);
    expect(group.children[0].userData.actorId).toBe('crate');
    group.traverse((obj) => {
      obj.geometry?.dispose?.();
      obj.material?.dispose?.();
    });
  });

  it('keeps a pending Rapier rebuild when Show flags are reapplied every frame', async () => {
    const view = Object.assign(Object.create(LevelCollisionOverlayMethods.prototype), {
      editMode: true,
      gameView: false,
      showCollision: true,
      world: { name: 'debounce' },
      scene: { add() {}, remove() {} },
      _rebuilds: 0,
    });
    view._rebuildLevelCollisionOverlay = async function rebuild() {
      this._rebuilds += 1;
      this._levelCollisionBuilding = false;
    };
    view.requestLevelCollisionOverlay();
    for (let i = 0; i < 8; i += 1) view.requestLevelCollisionOverlay();
    expect(view._levelCollisionTimer).toBeTruthy();
    await new Promise((resolve) => setTimeout(resolve, 80));
    expect(view._rebuilds).toBeGreaterThanOrEqual(1);
    expect(view._rebuilds).toBeLessThanOrEqual(2);
  });

  it('hides the wireframe of a hidden actor', () => {
    const overlay = createColliderDebugGroup(['shown', 'hidden'].map((actorId) => ({
      shape: 'ball', actorId, radius: 0.5,
    })));
    const view = Object.assign(Object.create(LevelCollisionOverlayMethods.prototype), {
      _levelCollisionOverlay: overlay,
      world: { getActor: (id) => ({ id }) },
      _isActorEditorVisible: (actor) => actor.id !== 'hidden',
    });
    view._applyLevelCollisionActorVisibility();
    expect(overlay.children.map((mesh) => mesh.visible)).toEqual([true, false]);
    overlay.traverse((obj) => {
      obj.geometry?.dispose?.();
      obj.material?.dispose?.();
    });
  });

  it('asks for a rebuild only when the moved actor or a child can collide', () => {
    const actor = (id, types, parentId = null) => ({
      id, parentId, getComponent: (type) => (types.includes(type) ? {} : undefined),
    });
    const lamp = actor('lamp', ['Light']);
    const folder = actor('folder', []);
    const wall = actor('wall', ['Brush'], 'folder');
    const world = { actors: [lamp, folder, wall] };
    expect(actorAffectsColliders(lamp, world)).toBe(false);
    expect(actorAffectsColliders(folder, world)).toBe(true);
    expect(actorAffectsColliders(wall, world)).toBe(true);
  });

  it('never builds the overlay where it is turned off (standalone player)', () => {
    const view = Object.assign(Object.create(LevelCollisionOverlayMethods.prototype), {
      editMode: true,
      world: {},
      levelCollisionEnabled: false,
    });
    view.requestLevelCollisionOverlay();
    expect(view._levelCollisionTimer).toBeFalsy();
  });
});
