import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createPreviewRagdoll } from '../runtime/ragdoll/previewRagdoll.js';
import { seatNpcMeshFeetOnOrigin } from '../runtime/play/npcPlaySystem.js';
import {
  isFloorLikeColliderSnapshot,
  propUnstickOffset,
} from '../runtime/ragdoll/ragdollEnvironmentColliders.js';

if (typeof globalThis.self === 'undefined') {
  globalThis.self = globalThis;
}

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const LIGHTHOUSE_GLB = path.join(
  rootDir,
  'public/assets/Project Content/Meshes/mesh_eaae583301f2.glb',
);

const keeper = {
  linearDamping: 0.45,
  angularDamping: 1.55,
  floorFriction: 1.05,
  bodyFriction: 0.95,
  restitution: 0,
  includeHands: false,
  jointLimits: true,
  impulseAim: 'forward',
  impulseTarget: 'hips',
};

async function loadKeeper() {
  const buf = readFileSync(LIGHTHOUSE_GLB);
  const ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
  const gltf = await new Promise((resolve, reject) => {
    new GLTFLoader().parse(ab, '', resolve, reject);
  });
  const root = gltf.scene;
  root.rotation.y = Math.PI;
  seatNpcMeshFeetOnOrigin(root, 1.7);
  root.updateMatrixWorld(true);
  return root;
}

function crateSnap(z) {
  return {
    shape: 'cuboid',
    halfExtents: { x: 0.35, y: 0.35, z: 0.35 },
    translation: { x: 0, y: 0.55, z },
    rotation: { x: 0, y: 0, z: 0, w: 1 },
    friction: 0.9,
    restitution: 0,
  };
}

function wallSnap(z) {
  return {
    shape: 'cuboid',
    halfExtents: { x: 4, y: 1.6, z: 0.12 },
    translation: { x: 0, y: 1.8, z },
    rotation: { x: 0, y: 0, z: 0, w: 1 },
    friction: 0.9,
    restitution: 0,
  };
}

function headY(root) {
  const head = root.getObjectByName('Head');
  head.updateWorldMatrix(true, false);
  return head.matrixWorld.elements[13];
}

describe('ragdoll crate slide-off', () => {
  it('pushes a draped point off a crate and ignores floors', () => {
    const crate = crateSnap(-1);
    expect(isFloorLikeColliderSnapshot(crate)).toBe(false);
    const push = propUnstickOffset({ x: 0.05, y: 0.62, z: -0.55 }, [crate]);
    expect(push).toBeTruthy();
    expect(push.z).toBeGreaterThan(0.9);
    expect(propUnstickOffset({ x: 0, y: 0.24, z: 0 }, [{
      shape: 'cuboid',
      halfExtents: { x: 4.5, y: 0.1, z: 4.5 },
      translation: { x: 0, y: 0.1, z: 0 },
    }])).toBeNull();
  });

  it.each([
    { force: 0.68, crateZ: -1.05 },
    { force: 0.68, crateZ: -0.95 },
    { force: 1.15, crateZ: -1.1 },
  ])('slides a lighthouse limp off a crate at force $force', async ({ force, crateZ }) => {
    const root = await loadKeeper();
    const sim = await createPreviewRagdoll(root, {
      floorY: 0.2,
      environmentColliders: [crateSnap(crateZ)],
      settings: keeper,
    });
    expect(sim.applyHit({
      impulseAim: 'forward',
      impulseTarget: 'hips',
      impulseStrength: force,
      impulseUpBias: 0.12,
      shoveDirX: 0,
      shoveDirZ: -1,
    })).toBe(true);
    const dt = 1 / 60;
    for (let i = 0; i < 300; i += 1) sim.step(dt);
    expect(sim.debugSnapshot().hips.pos[1]).toBeLessThan(0.5);
    expect(headY(root)).toBeLessThan(0.55);
    sim.dispose();
  });

  it('collapses a lighthouse limp piled on a wall', async () => {
    const root = await loadKeeper();
    const sim = await createPreviewRagdoll(root, {
      floorY: 0.2,
      environmentColliders: [wallSnap(-1.35)],
      settings: keeper,
    });
    expect(sim.applyHit({
      impulseAim: 'forward',
      impulseTarget: 'hips',
      impulseStrength: 1.4,
      impulseUpBias: 0.12,
      shoveDirX: 0,
      shoveDirZ: -1,
    })).toBe(true);
    const dt = 1 / 60;
    for (let i = 0; i < 300; i += 1) sim.step(dt);
    expect(sim.debugSnapshot().hips.pos[1]).toBeLessThan(0.5);
    expect(headY(root)).toBeLessThan(0.6);
    sim.dispose();
  });
});
