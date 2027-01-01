import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneSkinnedHierarchy } from 'three/addons/utils/SkeletonUtils.js';
import {
  bindCharacterPrefabSkeletalFollow,
  captureSkeletonRest,
  ensureSkeletonRest,
  skeletonsCompatible,
  updateCharacterPrefabSkeletalFollow,
} from '../runtime/play/characterPrefabSkeletonFollow.js';
import { orientCharacterMeshForPlay } from '../runtime/play/attachPlayerMesh.js';
import { seatCharacterMesh } from '../runtime/play/seatCharacterMesh.js';

if (typeof globalThis.self === 'undefined') {
  globalThis.self = globalThis;
}

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const LIGHTHOUSE_GLB = path.join(
  rootDir,
  'public/assets/Project Content/Meshes/mesh_eaae583301f2.glb',
);
const ALUNA_GLB = path.join(
  rootDir,
  'public/assets/Project Content/Meshes/mesh_6a3185c66a47.glb',
);

function makeRig({
  handY = 0,
  armatureScale = 0.01,
  extraBone = false,
} = {}) {
  const root = new THREE.Group();
  const armature = new THREE.Group();
  armature.name = 'Armature';
  armature.scale.setScalar(armatureScale);
  const hips = new THREE.Bone();
  hips.name = 'Hips';
  hips.position.set(0, 100, 0);
  const hand = new THREE.Bone();
  hand.name = 'RightHand';
  hand.position.set(20, handY, 0);
  hips.add(hand);
  if (extraBone) {
    const tail = new THREE.Bone();
    tail.name = 'Tail';
    hips.add(tail);
  }
  armature.add(hips);
  root.add(armature);
  root.updateMatrixWorld(true);
  captureSkeletonRest(root);
  return root;
}

function prefabExtra(root, { x = 0 } = {}) {
  const prefabRoot = new THREE.Group();
  prefabRoot.name = 'character-prefab';
  const actor = new THREE.Group();
  actor.name = 'act_extra';
  actor.userData.bbCharacterPrefabNode = true;
  actor.userData.bbCharacterPrefabMesh = true;
  actor.position.set(x, 0, 0);
  actor.add(root);
  prefabRoot.add(actor);
  return { prefabRoot, actor };
}

function boneWorld(root, name) {
  const bone = root.getObjectByName(name);
  bone.updateWorldMatrix(true, false);
  return new THREE.Vector3().setFromMatrixPosition(bone.matrixWorld);
}

async function loadClone(file) {
  const buf = readFileSync(file);
  const ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
  const gltf = await new Promise((resolve, reject) => {
    new GLTFLoader().parse(ab, '', resolve, reject);
  });
  const clone = cloneSkinnedHierarchy(gltf.scene);
  captureSkeletonRest(clone);
  return clone;
}

describe('character Prefab skeletal follow', () => {
  it('accepts matching rest poses and rejects a rest mismatch', () => {
    const body = makeRig();
    const same = makeRig();
    const other = makeRig({ handY: 8 });
    expect(skeletonsCompatible(ensureSkeletonRest(body), ensureSkeletonRest(same))).toBe(true);
    expect(skeletonsCompatible(ensureSkeletonRest(body), ensureSkeletonRest(other))).toBe(false);
  });

  it('validates compatibility from rest poses after the body has animated', () => {
    const body = makeRig();
    const extra = makeRig();
    body.getObjectByName('RightHand').position.y = 40;
    expect(skeletonsCompatible(ensureSkeletonRest(body), ensureSkeletonRest(extra))).toBe(true);
    expect(body.getObjectByName('RightHand').position.y).toBe(40);
  });

  it('copies the body pose onto a compatible extra and caches the bone map', () => {
    const body = makeRig();
    const extra = makeRig();
    const { prefabRoot, actor } = prefabExtra(extra);
    bindCharacterPrefabSkeletalFollow(prefabRoot, body);
    expect(actor.userData.bbSkeletonFollow.compatible).toBe(true);
    expect(actor.userData.bbSkeletonFollow.mapping.length).toBe(2);
    body.getObjectByName('RightHand').position.y = 25;
    body.getObjectByName('RightHand').rotation.z = 0.4;
    updateCharacterPrefabSkeletalFollow(prefabRoot, body);
    expect(extra.getObjectByName('RightHand').position.y).toBeCloseTo(25);
    expect(extra.getObjectByName('RightHand').rotation.z).toBeCloseTo(0.4);
  });

  it('leaves an incompatible extra in bind pose', () => {
    const body = makeRig();
    const extra = makeRig({ extraBone: true });
    const restY = extra.getObjectByName('RightHand').position.y;
    const { prefabRoot, actor } = prefabExtra(extra);
    bindCharacterPrefabSkeletalFollow(prefabRoot, body);
    expect(actor.userData.bbSkeletonFollow.compatible).toBe(false);
    expect(actor.userData.bbSkeletonIncompatible).toBe(true);
    body.getObjectByName('RightHand').position.y = 25;
    updateCharacterPrefabSkeletalFollow(prefabRoot, body);
    expect(extra.getObjectByName('RightHand').position.y).toBe(restY);
  });

  it('aligns a zero-offset compatible extra with the seated body and keeps an authored offset', () => {
    const pawn = new THREE.Group();
    pawn.position.y = 0.8;
    const meshSlot = new THREE.Object3D();
    const attachments = new THREE.Object3D();
    pawn.add(meshSlot);
    pawn.add(attachments);

    const body = makeRig();
    orientCharacterMeshForPlay(body);
    seatCharacterMesh(body, 160);
    meshSlot.add(body);

    const extra = makeRig();
    const { prefabRoot, actor } = prefabExtra(extra);
    attachments.add(prefabRoot);
    pawn.updateMatrixWorld(true);
    bindCharacterPrefabSkeletalFollow(prefabRoot, body);
    updateCharacterPrefabSkeletalFollow(prefabRoot, body);
    pawn.updateMatrixWorld(true);
    expect(boneWorld(extra, 'Hips').distanceTo(boneWorld(body, 'Hips'))).toBeLessThan(1e-5);
    expect(boneWorld(extra, 'RightHand').distanceTo(boneWorld(body, 'RightHand'))).toBeLessThan(1e-5);

    actor.position.set(1, 0, 0);
    updateCharacterPrefabSkeletalFollow(prefabRoot, body);
    pawn.updateMatrixWorld(true);
    const delta = boneWorld(extra, 'Hips').sub(boneWorld(body, 'Hips'));
    expect(delta.x).toBeCloseTo(1);
    expect(delta.y).toBeCloseTo(0);
    expect(delta.z).toBeCloseTo(0);
    expect(actor.position.x).toBe(1);
  });

  it('treats the lighthouse mesh as compatible with itself and incompatible with aluna01', async () => {
    const body = await loadClone(LIGHTHOUSE_GLB);
    const same = await loadClone(LIGHTHOUSE_GLB);
    const other = await loadClone(ALUNA_GLB);
    expect(skeletonsCompatible(ensureSkeletonRest(body), ensureSkeletonRest(same))).toBe(true);
    expect(skeletonsCompatible(ensureSkeletonRest(body), ensureSkeletonRest(other))).toBe(false);
  });
});
