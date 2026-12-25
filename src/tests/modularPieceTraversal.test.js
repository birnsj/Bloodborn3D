// Walking a player through modular pieces with real Rapier physics and the same
// locomotion call the Play controllers use.
import * as THREE from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { Actor } from '../core/Actor.js';
import { World } from '../core/World.js';
import { ModularPieceComponent } from '../components/ModularPieceComponent.js';
import { PhysicsWorld, PHYSICS_FIXED_DT, ensureRapier } from '../runtime/PhysicsWorld.js';
import { applyCapsuleLocomotion } from '../runtime/play/playInput.js';

const SPEED_MPS = 4.5;

beforeAll(async () => {
  await ensureRapier();
});

function place(shape, params, position = { x: 0, y: 0, z: 0 }) {
  const actor = new Actor({ name: shape });
  actor.transform.position = { ...position };
  actor.addComponent(new ModularPieceComponent({ shape, params }));
  return actor;
}

const floor = () => place('box', { width: 4000, height: 20, depth: 4000 }, { x: 0, y: -20, z: 0 });

/** Walk in one horizontal direction and report where the feet end up, in editor units. */
async function walk({ pieces, from, direction = { x: 0, z: 1 }, seconds }) {
  const world = new World({ name: 'traversal' });
  for (const actor of [floor(), ...pieces]) world.addActor(actor);
  const physics = new PhysicsWorld();
  await physics.init();
  physics.buildFromWorld(world);
  physics.spawnPlayer({ position: { x: from.x, y: 0, z: from.z }, eyeHeight: 160, radius: 30 });
  for (let i = 0; i < 20; i += 1) physics.step(PHYSICS_FIXED_DT);

  const wish = new THREE.Vector3(direction.x * SPEED_MPS, 0, direction.z * SPEED_MPS);
  let highest = 0;
  const feet = () => {
    const t = physics.playerBody.translation();
    return { x: t.x * 100, y: (t.y - physics._playerCapsule.height / 2) * 100, z: t.z * 100 };
  };
  for (let i = 0; i < Math.round(seconds / PHYSICS_FIXED_DT); i += 1) {
    applyCapsuleLocomotion(physics, { wish, speedMps: SPEED_MPS, jumpQueued: false });
    physics.step(PHYSICS_FIXED_DT);
    highest = Math.max(highest, feet().y);
  }
  const end = feet();
  physics.dispose();
  return { ...end, highest };
}

// Outer 256 × 256, 32 thick: the opening is 192 wide and 224 high at the crown.
const ARCH = { width: 256, height: 256, depth: 32, thickness: 32, rise: 96 };

describe('walking through a modular arch', () => {
  for (const archType of ['roman', 'gothic']) {
    it(`passes through the ${archType} opening`, async () => {
      const params = { ...ARCH, archType, rise: archType === 'gothic' ? 96 : ARCH.rise };
      const end = await walk({ pieces: [place('arch', params)], from: { x: 0, z: -300 }, seconds: 1.6 });
      expect(end.z).toBeGreaterThan(200);
      expect(Math.abs(end.x)).toBeLessThan(10);
      expect(end.y).toBeLessThan(10);
    });
  }

  it('is stopped by a leg', async () => {
    const end = await walk({ pieces: [place('arch', ARCH)], from: { x: 112, z: -300 }, seconds: 1.6 });
    // Front face is at z = -16; the 30 eu capsule walks up and rests against it.
    expect(end.z).toBeGreaterThan(-60);
    expect(end.z).toBeLessThan(-30);
  });

  it('is stopped by a crown lower than the player', async () => {
    const low = { width: 256, height: 160, depth: 32, thickness: 32, rise: 32 };
    const end = await walk({ pieces: [place('arch', low)], from: { x: 0, z: -300 }, seconds: 1.6 });
    expect(end.z).toBeGreaterThan(-80);
    expect(end.z).toBeLessThan(0);
  });
});

describe('walking on a modular ramp', () => {
  const RAMP = { width: 256, rise: 128, length: 256 };
  const platform = () => place('box', { width: 256, height: 128, depth: 512 }, { x: 0, y: 0, z: 384 });

  it('climbs from the low end onto a platform at the top', async () => {
    const end = await walk({
      pieces: [place('ramp', RAMP), platform()], from: { x: 0, z: -300 }, seconds: 1.8,
    });
    expect(end.z).toBeGreaterThan(200);
    expect(end.y).toBeGreaterThan(118);
    expect(end.y).toBeLessThan(150);
  });

  it('stands on the slope part way up at the slope height', async () => {
    const end = await walk({ pieces: [place('ramp', RAMP)], from: { x: 0, z: -300 }, seconds: 0.68 });
    // Surface height under the feet is rise × (z + length / 2) / length.
    expect(end.z).toBeGreaterThan(-60);
    expect(end.z).toBeLessThan(60);
    expect(Math.abs(end.y - (end.z + 128) / 2)).toBeLessThan(25);
  });

  it('is stopped by the side wall and by the tall back face', async () => {
    const side = await walk({
      pieces: [place('ramp', RAMP)], from: { x: -400, z: 80 }, direction: { x: 1, z: 0 }, seconds: 1.6,
    });
    expect(side.x).toBeGreaterThan(-170);
    expect(side.x).toBeLessThan(-145);
    expect(side.highest).toBeLessThan(20);

    const back = await walk({
      pieces: [place('ramp', RAMP)], from: { x: 0, z: 400 }, direction: { x: 0, z: -1 }, seconds: 1.6,
    });
    expect(back.z).toBeGreaterThan(145);
    expect(back.z).toBeLessThan(170);
    expect(back.highest).toBeLessThan(20);
  });
});
