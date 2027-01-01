import { describe, expect, it } from 'vitest';
import { World } from '../core/World.js';
import { createBrushFromBounds } from '../editor/brushFactory.js';
import { PhysicsWorld, PHYSICS_FIXED_DT, ensureRapier } from '../runtime/PhysicsWorld.js';
import { bindPawnPhysics } from '../runtime/play/bindPawnPhysics.js';
import { applyCapsuleLocomotion } from '../runtime/play/playInput.js';
import * as THREE from 'three';

async function worldWithFloor() {
  await ensureRapier();
  const world = new World({ name: 'Pawns', schemaVersion: 2 });
  const floor = createBrushFromBounds({
    kind: 'box',
    min: { x: -800, y: -20, z: -800 },
    max: { x: 800, y: 0, z: 800 },
    gridSize: 25,
    name: 'Floor',
    operation: 'add',
  });
  floor.id = 'floor';
  world.addActor(floor);
  const physics = new PhysicsWorld();
  await physics.init();
  physics.buildFromWorld(world);
  return physics;
}

describe('independent pawn physics bodies', () => {
  it('keeps the possessed Player on playerBody and gives each extra pawn its own body', async () => {
    const physics = await worldWithFloor();
    physics.spawnPlayer({ position: { x: 0, y: 0, z: 0 }, eyeHeight: 160, radius: 30 });
    physics.spawnPawn({ id: 'enemy_a', position: { x: -200, y: 0, z: 0 }, eyeHeight: 160, radius: 30 });
    physics.spawnPawn({ id: 'enemy_b', position: { x: 200, y: 0, z: 0 }, eyeHeight: 160, radius: 30 });

    expect(physics.playerBody).toBe(physics.getPawnBody('player'));
    expect(physics.getPawnBody('enemy_a')).toBeTruthy();
    expect(physics.getPawnBody('enemy_b')).toBeTruthy();
    expect(physics.getPawnBody('enemy_a')).not.toBe(physics.getPawnBody('enemy_b'));
    expect(physics.getPawnBody('enemy_a')).not.toBe(physics.playerBody);

    const view = bindPawnPhysics(physics, 'enemy_a');
    expect(view.playerBody).toBe(physics.getPawnBody('enemy_a'));
    view.setPlayerVelocity(1.5, 0, 0);
    expect(physics.getPawnBody('enemy_a').linvel().x).toBeCloseTo(1.5, 5);
    expect(physics.playerBody.linvel().x).toBeCloseTo(0, 5);

    physics.dispose();
  });

  it('lets extra pawns collide with the Player and with the floor', async () => {
    const physics = await worldWithFloor();
    physics.spawnPlayer({ position: { x: 0, y: 0, z: 0 }, eyeHeight: 160, radius: 30 });
    physics.spawnPawn({ id: 'enemy_a', position: { x: 40, y: 0, z: 0 }, eyeHeight: 160, radius: 30 });
    for (let i = 0; i < 20; i += 1) physics.step(PHYSICS_FIXED_DT);
    expect(physics.isPlayerGrounded()).toBe(true);
    expect(physics.isPawnGrounded('enemy_a')).toBe(true);

    const start = physics.getPawnBody('enemy_a').translation().x;
    const view = bindPawnPhysics(physics, 'enemy_a');
    for (let i = 0; i < 40; i += 1) {
      applyCapsuleLocomotion(view, {
        wish: new THREE.Vector3(-2, 0, 0),
        speedMps: 2,
        jumpQueued: false,
      });
      physics.step(PHYSICS_FIXED_DT);
    }
    const enemyX = physics.getPawnBody('enemy_a').translation().x;
    const playerX = physics.playerBody.translation().x;
    expect(enemyX).toBeLessThan(start);
    expect(enemyX - playerX).toBeGreaterThan(0.25);

    physics.dispose();
  });
});
