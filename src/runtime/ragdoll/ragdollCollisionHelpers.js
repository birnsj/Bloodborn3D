/**
 * Wireframe collision helpers for the ragdoll preview ("Show collision"): a standing bind-pose
 * set built without Rapier, plus the shared group builder / disposer the live limp also uses.
 *
 * Split out of previewRagdoll.js (file-size budget); previewRagdoll.js re-exports these names.
 */

import * as THREE from 'three';
import { DEFAULT_CHARACTER_RAGDOLL, normalizeCharacterRagdoll } from '../../characters/characterSchema.js';
import {
  LINK_RADIUS_DENSITY,
  RAGDOLL_GROUP_LIMB_L,
  RAGDOLL_GROUP_LIMB_R,
  ragdollPartCollisionMembership,
  resolveRagdollBones,
  ragdollPartIncluded,
  buildRagdollLinks,
  boneWorldPos,
  boneTipWorld,
  RAGDOLL_REFERENCE_HEIGHT_M,
  measureRagdollWorldExtents,
  computeRagdollFloorY,
  ragdollHeightRadiusScale,
} from './ragdollRig.js';


const HELPER_COLORS = Object.freeze({
  torso: 0x5ec8ff,
  left: 0x7dff9a,
  right: 0xffb04a,
  floor: 0x8899aa,
});

/**
 * Wireframe helpers matching Ragier capsule/ball/floor sizes.
 * @param {{
 *   key: string,
 *   shape: 'capsule'|'ball',
 *   radius: number,
 *   halfHeight?: number,
 *   midLocal?: THREE.Vector3,
 *   capsuleRot?: THREE.Quaternion,
 * }[]} partShapes
 * @param {{ floorY: number, floorHalf: number }} floor
 * @returns {THREE.Group}
 */
/**
 * Wireframe collision capsules for the standing bind pose (no Rapier).
 * Used by Show collision while armed/standing before Apply starts the limp.
 * @param {THREE.Object3D} root
 * @param {object} [settings]
 * @returns {THREE.Group|null}
 */
export function buildStandingRagdollCollisionHelpers(root, settings = {}) {
  if (!root) return null;
  root.updateMatrixWorld(true);
  const cfg = normalizeCharacterRagdoll({
    ...DEFAULT_CHARACTER_RAGDOLL,
    ...settings,
    enabled: true,
  });
  const bones = resolveRagdollBones(root);
  if (!bones.hips) return null;
  const extents = measureRagdollWorldExtents(bones);
  const heightScale = ragdollHeightRadiusScale(extents?.height ?? RAGDOLL_REFERENCE_HEIGHT_M);
  const radiusScale = (Number(cfg.radiusScale) || 1) * heightScale;
  const links = buildRagdollLinks(bones, {
    ...cfg,
    includeHands: cfg.includeHands !== false,
    radiusScale,
  });
  const partKeys = new Set(['hips']);
  for (const link of links) {
    partKeys.add(link.parentKey);
    partKeys.add(link.childKey);
  }
  for (const [key, bone] of Object.entries(bones)) {
    if (bone && ragdollPartIncluded(key, cfg)) partKeys.add(key);
  }

  const radiusMul = 0.82;
  const lengthMul = 0.88;
  const yUp = new THREE.Vector3(0, 1, 0);
  const tipLocal = new THREE.Vector3();
  const midLocal = new THREE.Vector3();
  const boneQuat = new THREE.Quaternion();
  const capsuleRot = new THREE.Quaternion();
  const partShapes = [];
  /** @type {{ key: string, pos: THREE.Vector3, quat: THREE.Quaternion }[]} */
  const poses = [];

  for (const key of partKeys) {
    const bone = bones[key];
    if (!bone) continue;
    const [baseR] = LINK_RADIUS_DENSITY[key] || [0.04, 1];
    const radius = baseR * radiusScale;
    const origin = boneWorldPos(bone);
    const tip = boneTipWorld(bone);
    bone.getWorldQuaternion(boneQuat);
    tipLocal.copy(tip).sub(origin).applyQuaternion(boneQuat.clone().invert());
    let length = tipLocal.length();
    if (length < 0.04) {
      length = 0.08;
      tipLocal.set(0, length, 0);
    }
    length *= lengthMul;
    tipLocal.setLength(length);
    const dir = tipLocal.clone().normalize();
    const safeRadius = Math.min(radius * radiusMul, length * 0.24);
    const halfHeight = Math.max(0.006, (length * 0.5) - safeRadius);
    midLocal.copy(dir).multiplyScalar(length * 0.5);
    capsuleRot.setFromUnitVectors(yUp, dir);
    const useBall = length < 0.1;
    const ballR = Math.max(safeRadius, 0.028);
    partShapes.push(useBall
      ? { key, shape: 'ball', radius: ballR }
      : {
        key,
        shape: 'capsule',
        radius: safeRadius,
        halfHeight,
        midLocal: midLocal.clone(),
        capsuleRot: capsuleRot.clone(),
      });
    poses.push({ key, pos: origin.clone(), quat: boneQuat.clone() });
  }

  if (!partShapes.length) return null;
  const floorY = computeRagdollFloorY(bones, 0);
  const floorHalf = Math.max(0.25, 0.2 * heightScale);
  const helpers = createRagdollCollisionHelperGroup(partShapes, { floorY, floorHalf });
  helpers.name = 'bbRagdollStandingCollisionHelpers';
  for (const pose of poses) {
    const pivot = helpers.getObjectByName(`bbRagdollColPivot_${pose.key}`);
    if (!pivot) continue;
    pivot.position.copy(pose.pos);
    pivot.quaternion.copy(pose.quat);
  }
  helpers.visible = true;
  helpers.frustumCulled = false;
  return helpers;
}

export function createRagdollCollisionHelperGroup(partShapes, floor) {
  const group = new THREE.Group();
  group.name = 'bbRagdollCollisionHelpers';
  group.frustumCulled = false;
  const matFor = (hex) => new THREE.MeshBasicMaterial({
    color: hex,
    wireframe: true,
    depthTest: false,
    depthWrite: false,
    transparent: true,
    opacity: 1,
    toneMapped: false,
  });
  const mats = {
    torso: matFor(HELPER_COLORS.torso),
    left: matFor(HELPER_COLORS.left),
    right: matFor(HELPER_COLORS.right),
    floor: matFor(HELPER_COLORS.floor),
  };

  for (const shape of partShapes || []) {
    const membership = ragdollPartCollisionMembership(shape.key);
    const mat = membership === RAGDOLL_GROUP_LIMB_L
      ? mats.left
      : membership === RAGDOLL_GROUP_LIMB_R
        ? mats.right
        : mats.torso;
    let mesh;
    if (shape.shape === 'ball') {
      mesh = new THREE.Mesh(
        new THREE.SphereGeometry(Math.max(0.01, shape.radius), 10, 8),
        mat,
      );
    } else {
      const hh = Math.max(0.004, shape.halfHeight || 0.01);
      const r = Math.max(0.008, shape.radius || 0.02);
      mesh = new THREE.Mesh(new THREE.CapsuleGeometry(r, hh * 2, 4, 8), mat);
      if (shape.midLocal) mesh.position.copy(shape.midLocal);
      if (shape.capsuleRot) mesh.quaternion.copy(shape.capsuleRot);
    }
    mesh.name = `bbRagdollCol_${shape.key}`;
    mesh.frustumCulled = false;
    mesh.renderOrder = 12;
    mesh.userData.ragdollPartKey = shape.key;
    const pivot = new THREE.Group();
    pivot.name = `bbRagdollColPivot_${shape.key}`;
    pivot.userData.ragdollPartKey = shape.key;
    pivot.frustumCulled = false;
    pivot.add(mesh);
    group.add(pivot);
  }

  if (floor && Number.isFinite(floor.floorY) && Number.isFinite(floor.floorHalf)) {
    const floorMesh = new THREE.Mesh(
      new THREE.BoxGeometry(8, Math.max(0.02, floor.floorHalf * 2), 8),
      mats.floor,
    );
    floorMesh.position.set(0, floor.floorY - floor.floorHalf, 0);
    floorMesh.name = 'bbRagdollColFloor';
    floorMesh.frustumCulled = false;
    floorMesh.renderOrder = 11;
    group.add(floorMesh);
  }

  group.userData.helperMaterials = Object.values(mats);
  return group;
}

export function disposeRagdollCollisionHelperGroup(group) {
  if (!group) return;
  group.traverse((obj) => {
    if (obj.geometry) obj.geometry.dispose?.();
  });
  const mats = group.userData?.helperMaterials;
  if (Array.isArray(mats)) {
    for (const m of mats) m.dispose?.();
  }
}
