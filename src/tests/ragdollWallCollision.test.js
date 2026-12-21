import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { World } from '../core/World.js';
import { PhysicsWorld, ensureRapier } from '../runtime/PhysicsWorld.js';
import { createBrushFromBounds } from '../runtime/brushFactory.js';
import { createPreviewRagdoll } from '../runtime/ragdoll/previewRagdoll.js';
import { isFloorLikeColliderSnapshot } from '../runtime/ragdoll/ragdollEnvironmentColliders.js';

function bone(name, parent, x, y, z) {
  const b = new THREE.Bone();
  b.name = name;
  b.position.set(x, y, z);
  parent.add(b);
  return b;
}

function makePosedHumanoid() {
  const root = new THREE.Group();
  const hips = bone('mixamorigHips', root, 0, 0.95, 0);
  const spine = bone('mixamorigSpine', hips, 0, 0.1, 0);
  const spine1 = bone('mixamorigSpine1', spine, 0, 0.15, 0);
  const spine2 = bone('mixamorigSpine2', spine1, 0, 0.15, 0);
  const neck = bone('mixamorigNeck', spine2, 0, 0.15, 0);
  bone('mixamorigHead', neck, 0, 0.1, 0);
  for (const [side, sx] of [['Left', 1], ['Right', -1]]) {
    const up = bone(`mixamorig${side}UpLeg`, hips, sx * 0.09, -0.05, 0);
    const leg = bone(`mixamorig${side}Leg`, up, 0, -0.42, 0);
    bone(`mixamorig${side}Foot`, leg, 0, -0.42, 0);
    const sh = bone(`mixamorig${side}Shoulder`, spine2, sx * 0.05, 0.1, 0);
    const arm = bone(`mixamorig${side}Arm`, sh, sx * 0.12, 0, 0);
    const fore = bone(`mixamorig${side}ForeArm`, arm, sx * 0.28, 0, 0);
    bone(`mixamorig${side}Hand`, fore, sx * 0.26, 0, 0);
  }
  root.updateMatrixWorld(true);
  return root;
}

function wallSnapshot(z, halfZ = 0.15) {
  return {
    shape: 'cuboid',
    halfExtents: { x: 4, y: 2, z: halfZ },
    translation: { x: 0, y: 2, z },
    rotation: { x: 0, y: 0, z: 0, w: 1 },
    friction: 0.9,
    restitution: 0,
  };
}

function shoveTowardWall(sim, force) {
  return sim.applyHit({
    impulseAim: 'forward',
    impulseTarget: 'hips',
    impulseStrength: force,
    impulseUpBias: 0.08,
    shoveDirX: 0,
    shoveDirZ: -1,
  });
}

function minPartZ(sim) {
  let minZ = Infinity;
  for (const part of Object.values(sim.debugSnapshot())) {
    minZ = Math.min(minZ, part.pos[2]);
  }
  return minZ;
}

function trackShove(sim, seconds) {
  const dt = 1 / 60;
  let minHipsZ = Infinity;
  let minAnyZ = Infinity;
  let hipsZAfterMin = 0;
  let prevHipsZ = sim.debugSnapshot().hips.pos[2];
  let sawToward = false;
  let bounced = false;
  for (let i = 0; i < Math.round(seconds * 60); i += 1) {
    sim.step(dt);
    const hipsZ = sim.debugSnapshot().hips.pos[2];
    minHipsZ = Math.min(minHipsZ, hipsZ);
    minAnyZ = Math.min(minAnyZ, minPartZ(sim));
    if (hipsZ > minHipsZ + 0.03) hipsZAfterMin = Math.max(hipsZAfterMin, hipsZ - minHipsZ);
    const vz = hipsZ - prevHipsZ;
    prevHipsZ = hipsZ;
    if (vz < -0.002) sawToward = true;
    if (sawToward && vz > 0.002) bounced = true;
  }
  return { minHipsZ, minAnyZ, hipsZAfterMin, bounced };
}

describe('ragdoll wall collision', () => {
  it('treats thin Y cuboids as floors and tall thin Z cuboids as walls', () => {
    expect(isFloorLikeColliderSnapshot({
      shape: 'cuboid',
      halfExtents: { x: 4.5, y: 0.1, z: 4.5 },
    })).toBe(true);
    expect(isFloorLikeColliderSnapshot({
      shape: 'cuboid',
      halfExtents: { x: 4.5, y: 1.6, z: 0.12 },
    })).toBe(false);
    expect(isFloorLikeColliderSnapshot({
      shape: 'cuboid',
      halfExtents: { x: 0.35, y: 0.35, z: 0.35 },
    })).toBe(false);
    expect(isFloorLikeColliderSnapshot({
      shape: 'cuboid',
      halfExtents: { x: 0.45, y: 0.28, z: 0.45 },
    })).toBe(false);
  });

  it('snapshots Play brush walls in meters', async () => {
    await ensureRapier();
    const world = new World({ name: 'WallSnap', schemaVersion: 2 });
    const wall = createBrushFromBounds({
      kind: 'wall',
      min: { x: -200, y: 0, z: -460 },
      max: { x: 200, y: 320, z: -440 },
      gridSize: 20,
      name: 'Wall N',
      operation: 'add',
    });
    wall.id = 'wall_n';
    world.addActor(wall);
    const physics = new PhysicsWorld();
    await physics.init();
    physics.buildFromWorld(world);
    const snaps = physics.exportStaticColliderSnapshots();
    expect(snaps.length).toBeGreaterThan(0);
    expect(snaps[0].shape).toBe('cuboid');
    expect(snaps[0].translation.z).toBeCloseTo(-4.5, 2);
    physics.dispose();
  });

  it.each([0.42, 1.25])('stops a force %s limp at a wall instead of passing through', async (force) => {
    const wallZ = -0.72;
    const halfZ = 0.15;
    const innerFace = wallZ + halfZ;
    const withWall = await createPreviewRagdoll(makePosedHumanoid(), {
      floorY: 0,
      environmentColliders: [wallSnapshot(wallZ, halfZ)],
      settings: { impulseAim: 'forward', impulseTarget: 'hips' },
    });
    expect(shoveTowardWall(withWall, force)).toBe(true);
    const hit = trackShove(withWall, 2.4);
    withWall.dispose();

    const open = await createPreviewRagdoll(makePosedHumanoid(), {
      floorY: 0,
      settings: { impulseAim: 'forward', impulseTarget: 'hips' },
    });
    expect(shoveTowardWall(open, force)).toBe(true);
    const free = trackShove(open, 2.4);
    open.dispose();

    // Capsule radii keep parts just shy of the inner face; without a wall they travel past it.
    expect(hit.minAnyZ).toBeGreaterThan(innerFace - 0.28);
    expect(free.minAnyZ).toBeLessThan(innerFace - 0.35);
    expect(hit.minHipsZ).toBeGreaterThan(free.minHipsZ + 0.12);
  });

  it('does not leave a limp frozen on top of a crate', async () => {
    const crate = {
      shape: 'cuboid',
      halfExtents: { x: 0.35, y: 0.35, z: 0.35 },
      translation: { x: 0, y: 0.35, z: -1.05 },
      rotation: { x: 0, y: 0, z: 0, w: 1 },
      friction: 0.9,
      restitution: 0,
    };
    const sim = await createPreviewRagdoll(makePosedHumanoid(), {
      floorY: 0,
      environmentColliders: [crate],
      settings: { impulseAim: 'forward', impulseTarget: 'hips', linearDamping: 0.25 },
    });
    expect(shoveTowardWall(sim, 0.95)).toBe(true);
    trackShove(sim, 4);
    const hipsY = sim.debugSnapshot().hips.pos[1];
    // Crate top is 0.70 m; a stuck drape keeps the pelvis near that height.
    expect(hipsY).toBeLessThan(0.58);
    sim.dispose();
  });

  it('lets a wall hit collapse to the floor instead of freezing upright', async () => {
    const sim = await createPreviewRagdoll(makePosedHumanoid(), {
      floorY: 0,
      environmentColliders: [wallSnapshot(-1.15)],
      settings: { impulseAim: 'forward', impulseTarget: 'hips' },
    });
    expect(shoveTowardWall(sim, 1.2)).toBe(true);
    trackShove(sim, 4);
    expect(sim.debugSnapshot().hips.pos[1]).toBeLessThan(0.55);
    sim.dispose();
  });

  it('rebounds off the wall after impact', async () => {
    const sim = await createPreviewRagdoll(makePosedHumanoid(), {
      floorY: 0,
      environmentColliders: [wallSnapshot(-0.72)],
      settings: {
        impulseAim: 'forward',
        impulseTarget: 'hips',
        linearDamping: 0.15,
      },
    });
    expect(shoveTowardWall(sim, 1.05)).toBe(true);
    const track = trackShove(sim, 2.2);
    expect(track.bounced || track.hipsZAfterMin > 0.04).toBe(true);
    sim.dispose();
  });
});
