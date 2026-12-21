import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createPreviewRagdoll } from '../editor/meshy/previewRagdoll.js';
import { buildCharacterBasis } from '../editor/meshy/ragdollHumanTemplate.js';
import { animationDocToThreeClip } from '../runtime/animation/clipThreeBridge.js';
import { seatNpcMeshFeetOnOrigin } from '../runtime/play/npcPlaySystem.js';

if (typeof globalThis.self === 'undefined') {
  globalThis.self = globalThis;
}

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const LIGHTHOUSE_GLB = path.join(
  rootDir,
  'public/assets/Project Content/Meshes/mesh_eaae583301f2.glb',
);
const IDLE_DOC = path.join(rootDir, 'public/animations/anim_15061e69f8f0.json');

function worldPos(obj) {
  obj.updateWorldMatrix(true, false);
  const e = obj.matrixWorld.elements;
  return new THREE.Vector3(e[12], e[13], e[14]);
}

function findBone(root, name) {
  let hit = null;
  root.traverse((obj) => {
    if (!hit && obj.isBone && obj.name === name) hit = obj;
  });
  return hit;
}

async function loadRoot() {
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

function applyIdle(root, time) {
  const clip = animationDocToThreeClip(JSON.parse(readFileSync(IDLE_DOC, 'utf8')));
  const mixer = new THREE.AnimationMixer(root);
  mixer.clipAction(clip).play();
  mixer.update(time);
  root.updateMatrixWorld(true);
}

function boneSides(root, leftName, rightName) {
  const basis = buildCharacterBasis(findBone(root, 'Hips'));
  const chest = worldPos(findBone(root, 'Spine02'));
  const left = worldPos(findBone(root, leftName));
  const right = worldPos(findBone(root, rightName));
  return {
    left: left.clone().sub(chest).dot(basis.right),
    right: right.clone().sub(chest).dot(basis.right),
    span: left.distanceTo(right),
  };
}

function handSides(root) {
  return boneSides(root, 'LeftHand', 'RightHand');
}

function forearmSides(root) {
  return boneSides(root, 'LeftForeArm', 'RightForeArm');
}

async function limpFrom(root) {
  const sim = await createPreviewRagdoll(root, {
    floorY: 0,
    settings: {
      impulseAim: 'forward',
      impulseTarget: 'hips',
      impulseStrength: 0.68,
      impulseUpBias: 0.12,
      jointLimits: true,
    },
  });
  expect(sim).toBeTruthy();
  expect(sim.applyHit({
    impulseAim: 'forward',
    impulseTarget: 'hips',
    impulseStrength: 0.68,
    impulseUpBias: 0.12,
  })).toBe(true);
  let minForeSpan = Infinity;
  let foreCrossed = false;
  for (let i = 0; i < 150; i += 1) {
    sim.step(1 / 60);
    if (i % 3 !== 0) continue;
    // Wrists now simulate, so a hand can swing across for a frame while the
    // forearm stays on its own side. Crossing is judged on the forearms.
    const sample = forearmSides(root);
    minForeSpan = Math.min(minForeSpan, sample.span);
    if (sample.left < -0.04 || sample.right > 0.04) foreCrossed = true;
  }
  const end = handSides(root);
  sim.dispose();
  return { minForeSpan, foreCrossed, end };
}

describe('ragdollShoulderDrop', () => {
  it('keeps lighthouse hands uncrossed from bind and jumping-jack deaths', async () => {
    const poses = [
      { name: 'bind', time: null },
      { name: 'idle0', time: 0 },
      { name: 'idle0.8', time: 0.8 },
      { name: 'idle1.2', time: 1.2 },
      { name: 'idle1.6', time: 1.6 },
      { name: 'idle2', time: 2 },
    ];
    for (const pose of poses) {
      const root = await loadRoot();
      if (pose.time != null) applyIdle(root, pose.time);
      const result = await limpFrom(root);
      expect(result.foreCrossed, `${pose.name} forearm crossed`).toBe(false);
      expect(result.end.left, `${pose.name} left hand`).toBeGreaterThan(0.08);
      expect(result.end.right, `${pose.name} right hand`).toBeLessThan(-0.08);
      expect(result.minForeSpan, `${pose.name} min forearm span`).toBeGreaterThan(0.16);
      if (pose.name === 'bind') {
        expect(result.end.span, 'bind end span').toBeLessThan(0.95);
      }
    }
  }, 30000);
});
