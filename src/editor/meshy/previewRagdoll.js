/**
 * Characters-preview ragdoll for Meshy `meshyrig` (default Auto-rig skeleton).
 *
 * meshyrig facts (from Meshy + our GLBs):
 * - Armature scale ~0.01 (cm bones → meter world)
 * - Spine: Hips → Spine02 → Spine01 → Spine → neck / LeftShoulder / RightShoulder
 * - Limbs use Mixamo-like names (LeftArm, LeftUpLeg, …) without mixamorig prefix
 *
 * Sim rules (keep simple until the limp looks right):
 * - Physics in bone world meters (Armature 0.01 + import height wrap included)
 * - Floor Y + capsule radii from that same bone space (not computePreviewBounds)
 * - Sync writes physics pos/rot into bones using parent world scale × bind local scale
 *   (unit-scale world compose tears Meshy skin / IBMs — “explode into polys”)
 * - Never bake Armature scale into bone.scale
 * - Selective body collision (limbs vs torso); contacts off between linked pairs
 * - Impulse joints: spherical torso/shoulders; revolute knees/elbows with limits
 */

import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import {
  DEFAULT_CHARACTER_RAGDOLL,
  normalizeCharacterRagdoll,
} from '../../characters/characterSchema.js';
import { ensureRapier } from '../../runtime/PhysicsWorld.js';

/** Exact meshyrig / Mixamo-compatible aliases (match after prefix strip). */
export const RAGDOLL_BONE_ALIASES = {
  hips: ['Hips', 'hips', 'Pelvis', 'mixamorigHips'],
  neck: ['Neck', 'neck', 'mixamorigNeck'],
  head: ['Head', 'head', 'mixamorigHead'],
  leftUpperLeg: ['LeftUpLeg', 'LeftUpperLeg', 'mixamorigLeftUpLeg'],
  leftLowerLeg: ['LeftLeg', 'LeftLowerLeg', 'mixamorigLeftLeg'],
  leftFoot: ['LeftFoot', 'mixamorigLeftFoot'],
  rightUpperLeg: ['RightUpLeg', 'RightUpperLeg', 'mixamorigRightUpLeg'],
  rightLowerLeg: ['RightLeg', 'RightLowerLeg', 'mixamorigRightLeg'],
  rightFoot: ['RightFoot', 'mixamorigRightFoot'],
  leftShoulder: ['LeftShoulder', 'mixamorigLeftShoulder'],
  leftUpperArm: ['LeftArm', 'LeftUpperArm', 'mixamorigLeftArm'],
  leftLowerArm: ['LeftForeArm', 'LeftLowerArm', 'mixamorigLeftForeArm'],
  leftHand: ['LeftHand', 'mixamorigLeftHand'],
  rightShoulder: ['RightShoulder', 'mixamorigRightShoulder'],
  rightUpperArm: ['RightArm', 'RightUpperArm', 'mixamorigRightArm'],
  rightLowerArm: ['RightForeArm', 'RightLowerArm', 'mixamorigRightForeArm'],
  rightHand: ['RightHand', 'mixamorigRightHand'],
};

/** Radius (m) + density per part. */
const LINK_RADIUS_DENSITY = Object.freeze({
  spine: [0.07, 1.6],
  spine1: [0.065, 1.4],
  spine2: [0.06, 1.3],
  neck: [0.035, 0.9],
  head: [0.05, 1],
  leftShoulder: [0.035, 0.8],
  rightShoulder: [0.035, 0.8],
  leftUpperArm: [0.04, 0.85],
  rightUpperArm: [0.04, 0.85],
  leftLowerArm: [0.032, 0.75],
  rightLowerArm: [0.032, 0.75],
  leftHand: [0.028, 0.55],
  rightHand: [0.028, 0.55],
  leftUpperLeg: [0.06, 1.15],
  rightUpperLeg: [0.06, 1.15],
  leftLowerLeg: [0.05, 0.95],
  rightLowerLeg: [0.05, 0.95],
  leftFoot: [0.035, 0.75],
  rightFoot: [0.035, 0.75],
});

export const RAGDOLL_GROUP_GROUND = 0b0001;
/** @deprecated Prefer TORSO / LIMB_L / LIMB_R — kept for older tests. */
export const RAGDOLL_GROUP_BODY = 0b0010;
export const RAGDOLL_GROUP_TORSO = 0b0010;
export const RAGDOLL_GROUP_LIMB_L = 0b0100;
export const RAGDOLL_GROUP_LIMB_R = 0b1000;

/** @param {number} membership @param {number} filter */
export function packCollisionGroups(membership, filter) {
  return ((membership & 0xffff) << 16) | (filter & 0xffff);
}

/** Membership bit for a ragdoll part (torso vs left/right limbs). */
export function ragdollPartCollisionMembership(key) {
  const k = String(key || '');
  if (k.startsWith('left')) return RAGDOLL_GROUP_LIMB_L;
  if (k.startsWith('right')) return RAGDOLL_GROUP_LIMB_R;
  return RAGDOLL_GROUP_TORSO;
}

/**
 * Collision filter: floor always; with bodyCollision, limbs hit torso (not same-side
 * limb stacks / opposite thigh at the crotch — those fight the bind pose).
 * @param {string} key
 * @param {boolean} bodyCollision
 */
export function collisionGroupsForPart(key, bodyCollision) {
  const membership = ragdollPartCollisionMembership(key);
  if (!bodyCollision) {
    return packCollisionGroups(membership, RAGDOLL_GROUP_GROUND);
  }
  if (membership === RAGDOLL_GROUP_TORSO) {
    return packCollisionGroups(
      membership,
      RAGDOLL_GROUP_GROUND | RAGDOLL_GROUP_LIMB_L | RAGDOLL_GROUP_LIMB_R,
    );
  }
  // Limb: ground + torso only (not other limbs).
  return packCollisionGroups(membership, RAGDOLL_GROUP_GROUND | RAGDOLL_GROUP_TORSO);
}

export function groundCollisionGroups() {
  return packCollisionGroups(
    RAGDOLL_GROUP_GROUND,
    RAGDOLL_GROUP_TORSO | RAGDOLL_GROUP_LIMB_L | RAGDOLL_GROUP_LIMB_R,
  );
}

export function normalizeRagdollBoneName(name) {
  return String(name || '')
    .replace(/^mixamorig/i, '')
    .replace(/^.*:/, '');
}

export function boneNameMatchesAlias(name, candidate) {
  return normalizeRagdollBoneName(name) === normalizeRagdollBoneName(candidate);
}

export function findRagdollBone(root, candidates) {
  if (!root || !candidates?.length) return null;
  let found = null;
  root.traverse((obj) => {
    if (found || !obj.isBone) return;
    if (candidates.some((c) => boneNameMatchesAlias(obj.name || '', c))) found = obj;
  });
  return found;
}

export function isSpineBoneName(name) {
  const n = normalizeRagdollBoneName(name);
  if (/^chest$/i.test(n)) return true;
  return /^spine/i.test(n);
}

/**
 * meshyrig: Hips → Spine02 → Spine01 → Spine
 * Mixamo fallback: Hips → Spine → Spine1 → Spine2
 * @param {THREE.Bone} hips
 * @returns {THREE.Bone[]}
 */
export function collectSpineChainFromHips(hips) {
  const chain = [];
  if (!hips) return chain;
  let current = hips;
  while (current) {
    const next = current.children.find((c) => c.isBone && isSpineBoneName(c.name));
    if (!next) break;
    chain.push(next);
    current = next;
  }
  return chain;
}

export function ragdollJointKind(parentKey, childKey) {
  if (
    (parentKey === 'leftUpperLeg' && childKey === 'leftLowerLeg')
    || (parentKey === 'rightUpperLeg' && childKey === 'rightLowerLeg')
  ) return 'knee';
  if (
    (parentKey === 'leftUpperArm' && childKey === 'leftLowerArm')
    || (parentKey === 'rightUpperArm' && childKey === 'rightLowerArm')
  ) return 'elbow';
  return 'spherical';
}

/**
 * @param {THREE.Object3D} root
 * @returns {Record<string, THREE.Bone|null>}
 */
export function resolveRagdollBones(root) {
  const out = {
    hips: null,
    spine: null,
    spine1: null,
    spine2: null,
    neck: null,
    head: null,
    leftShoulder: null,
    rightShoulder: null,
    leftUpperArm: null,
    leftLowerArm: null,
    leftHand: null,
    rightUpperArm: null,
    rightLowerArm: null,
    rightHand: null,
    leftUpperLeg: null,
    leftLowerLeg: null,
    leftFoot: null,
    rightUpperLeg: null,
    rightLowerLeg: null,
    rightFoot: null,
  };
  for (const [key, aliases] of Object.entries(RAGDOLL_BONE_ALIASES)) {
    out[key] = findRagdollBone(root, aliases);
  }
  if (out.hips) {
    const chain = collectSpineChainFromHips(out.hips);
    out.spine = null;
    out.spine1 = null;
    out.spine2 = null;
    if (chain.length === 1) {
      out.spine = chain[0];
    } else if (chain.length === 2) {
      out.spine = chain[0];
      out.spine2 = chain[1];
    } else if (chain.length >= 3) {
      // meshyrig: [Spine02, Spine01, Spine] → spine / spine1 / spine2(chest)
      out.spine = chain[0];
      out.spine1 = chain[1];
      out.spine2 = chain[chain.length - 1];
    }
  }
  return out;
}

export function ragdollPartIncluded(key, opts = {}) {
  if (key === 'hips' || key === 'spine' || key === 'spine1' || key === 'spine2') return true;
  if (key === 'neck' || key === 'head') return opts.includeHead !== false;
  if (
    key === 'leftShoulder' || key === 'rightShoulder'
    || key === 'leftUpperArm' || key === 'rightUpperArm'
    || key === 'leftLowerArm' || key === 'rightLowerArm'
  ) {
    return opts.includeArms !== false;
  }
  if (key === 'leftHand' || key === 'rightHand') {
    return opts.includeArms !== false && opts.includeHands !== false;
  }
  if (key === 'leftFoot' || key === 'rightFoot') return opts.includeFeet !== false;
  return true;
}

/**
 * Links follow real bone parents (required for meshyrig inverted spine + shoulders).
 */
export function buildRagdollLinks(bones, opts = {}) {
  const radiusScale = Number.isFinite(opts.radiusScale) ? opts.radiusScale : 1;
  const densityScale = Number.isFinite(opts.densityScale) ? opts.densityScale : 1;
  /** @type {Map<THREE.Bone, string>} */
  const keyForBone = new Map();
  for (const [key, bone] of Object.entries(bones)) {
    if (bone && ragdollPartIncluded(key, opts)) keyForBone.set(bone, key);
  }

  const links = [];
  for (const [key, bone] of Object.entries(bones)) {
    if (!bone || key === 'hips' || !ragdollPartIncluded(key, opts)) continue;
    let parentObj = bone.parent;
    let parentKey = null;
    while (parentObj) {
      const pk = keyForBone.get(parentObj);
      if (pk) {
        parentKey = pk;
        break;
      }
      parentObj = parentObj.parent;
    }
    if (!parentKey) continue;
    const [radius, density] = LINK_RADIUS_DENSITY[key] || [0.04, 1];
    links.push({
      parentKey,
      childKey: key,
      radius: radius * radiusScale,
      density: density * densityScale,
      joint: ragdollJointKind(parentKey, key),
    });
  }
  return links;
}

export function resolveDeathImpulse(settings) {
  const imp = Number(settings.impulseStrength) || 0;
  const up = Number.isFinite(settings.impulseUpBias) ? settings.impulseUpBias : 0.35;
  let x = 0;
  let z = 0;
  switch (settings.impulseAim) {
    case 'forward': z = -imp; break;
    case 'back': z = imp; break;
    case 'left': x = -imp; break;
    case 'right': x = imp; break;
    default:
      x = (Math.random() - 0.5) * imp;
      z = (Math.random() - 0.5) * imp;
      break;
  }
  return { x, y: Math.max(0, imp * up), z };
}

export function resolveImpulseTargetKey(entries, target) {
  const prefer = target === 'chest'
    ? ['spine2', 'spine1', 'spine', 'hips']
    : target === 'head'
      ? ['head', 'neck', 'spine2', 'spine1', 'spine', 'hips']
      : ['hips', 'spine', 'spine1', 'spine2'];
  for (const key of prefer) {
    if (entries.has(key)) return key;
  }
  return null;
}

function boneWorldPos(bone, target = new THREE.Vector3()) {
  return bone.getWorldPosition(target);
}

function boneTipWorld(bone, fallbackLength = 0.12) {
  const childBone = bone.children.find((c) => c.isBone);
  if (childBone) return boneWorldPos(childBone);
  const p = boneWorldPos(bone);
  const q = bone.getWorldQuaternion(new THREE.Quaternion());
  // fallbackLength is meters in *world* space (already includes Armature / import scale).
  return p.clone().add(new THREE.Vector3(0, fallbackLength, 0).applyQuaternion(q));
}

/** Reference standing height for meshyrig capsule authoring (meters). */
export const RAGDOLL_REFERENCE_HEIGHT_M = 1.7;

/**
 * World-space extents from resolved bones (includes Armature 0.01 + import height wrap).
 * @param {Record<string, THREE.Bone|null>} bones
 * @returns {{ minY: number, maxY: number, height: number }|null}
 */
export function measureRagdollWorldExtents(bones) {
  if (!bones) return null;
  let minY = Infinity;
  let maxY = -Infinity;
  let any = false;
  for (const bone of Object.values(bones)) {
    if (!bone) continue;
    any = true;
    const origin = boneWorldPos(bone);
    minY = Math.min(minY, origin.y);
    maxY = Math.max(maxY, origin.y);
    const tip = boneTipWorld(bone);
    minY = Math.min(minY, tip.y);
    maxY = Math.max(maxY, tip.y);
  }
  if (!any || !Number.isFinite(minY) || !Number.isFinite(maxY)) return null;
  return { minY, maxY, height: Math.max(0.05, maxY - minY) };
}

/**
 * Physics floor from bone feet in the same world space as ragdoll bodies.
 * Do not use computePreviewBounds here — that strips Armature/import scale.
 * @param {Record<string, THREE.Bone|null>} bones
 * @param {number} [fallback=0]
 */
export function computeRagdollFloorY(bones, fallback = 0) {
  const footKeys = ['leftFoot', 'rightFoot', 'leftLowerLeg', 'rightLowerLeg'];
  let minY = Infinity;
  for (const key of footKeys) {
    const bone = bones?.[key];
    if (!bone) continue;
    const origin = boneWorldPos(bone);
    minY = Math.min(minY, origin.y);
    minY = Math.min(minY, boneTipWorld(bone).y);
  }
  if (Number.isFinite(minY)) return minY;
  const ext = measureRagdollWorldExtents(bones);
  return ext ? ext.minY : fallback;
}

/**
 * Scale authored capsule radii to the live skeleton height (import wrap / height_meters).
 * @param {number} heightMeters
 */
export function ragdollHeightRadiusScale(heightMeters) {
  const h = Number(heightMeters);
  if (!Number.isFinite(h) || h <= 0) return 1;
  return THREE.MathUtils.clamp(h / RAGDOLL_REFERENCE_HEIGHT_M, 0.45, 2.75);
}

function worldToBodyLocal(body, worldPoint) {
  const t = body.translation();
  const r = body.rotation();
  const q = new THREE.Quaternion(r.x, r.y, r.z, r.w);
  const local = worldPoint.clone().sub(new THREE.Vector3(t.x, t.y, t.z));
  local.applyQuaternion(q.clone().invert());
  return { x: local.x, y: local.y, z: local.z };
}

function worldDirToBodyLocal(body, worldDir) {
  const r = body.rotation();
  const q = new THREE.Quaternion(r.x, r.y, r.z, r.w);
  const local = worldDir.clone().applyQuaternion(q.clone().invert());
  if (local.lengthSq() < 1e-10) return { x: 1, y: 0, z: 0 };
  local.normalize();
  return { x: local.x, y: local.y, z: local.z };
}

/**
 * Hinge axis in world space for knee/elbow (character-right / character-forward from hips).
 * @param {'knee'|'elbow'} kind
 * @param {Record<string, THREE.Bone|null>} bones
 */
export function ragdollHingeAxisWorld(kind, bones) {
  const hips = bones?.hips;
  const q = new THREE.Quaternion();
  if (hips) hips.getWorldQuaternion(q);
  if (kind === 'knee') {
    return new THREE.Vector3(1, 0, 0).applyQuaternion(q).normalize();
  }
  return new THREE.Vector3(0, 0, 1).applyQuaternion(q).normalize();
}

/**
 * Write a physics world pose onto a bone without destroying Meshy Armature scale.
 * Target world matrix = T(physics) · R(physics) · S(parentWorld × bindLocal).
 * Then local TRS is recovered and bind local scale is restored.
 *
 * @param {THREE.Bone} bone
 * @param {THREE.Vector3} worldPos
 * @param {THREE.Quaternion} worldQuat
 * @param {THREE.Vector3} bindScale
 * @param {{
 *   worldMat?: THREE.Matrix4,
 *   localMat?: THREE.Matrix4,
 *   invParent?: THREE.Matrix4,
 *   worldScale?: THREE.Vector3,
 *   junkScale?: THREE.Vector3,
 * }} [scratch]
 */
export function applyRagdollWorldPoseToBone(bone, worldPos, worldQuat, bindScale, scratch = {}) {
  const worldMat = scratch.worldMat || new THREE.Matrix4();
  const localMat = scratch.localMat || new THREE.Matrix4();
  const invParent = scratch.invParent || new THREE.Matrix4();
  const worldScale = scratch.worldScale || new THREE.Vector3();
  const junkScale = scratch.junkScale || new THREE.Vector3();

  const parent = bone.parent;
  if (parent) {
    parent.updateWorldMatrix(true, false);
    parent.getWorldScale(worldScale);
    worldScale.multiply(bindScale);
    worldMat.compose(worldPos, worldQuat, worldScale);
    invParent.copy(parent.matrixWorld).invert();
    localMat.copy(invParent).multiply(worldMat);
    localMat.decompose(bone.position, bone.quaternion, junkScale);
    bone.scale.copy(bindScale);
  } else {
    bone.position.copy(worldPos);
    bone.quaternion.copy(worldQuat);
    bone.scale.copy(bindScale);
  }
}

export function ragdollSettingsKey(settings) {
  const s = normalizeCharacterRagdoll(settings);
  return [
    s.gravityScale,
    s.radiusScale,
    s.densityScale,
    s.linearDamping,
    s.angularDamping,
    s.floorFriction,
    s.bodyFriction,
    s.restitution,
    s.impulseStrength,
    s.torqueStrength,
    s.impulseUpBias,
    s.impulseAim,
    s.impulseTarget,
    s.includeArms ? 1 : 0,
    s.includeHead ? 1 : 0,
    s.includeHands ? 1 : 0,
    s.includeFeet ? 1 : 0,
    s.selfCollision ? 1 : 0,
    s.jointLimits ? 1 : 0,
  ].join('|');
}

/**
 * @param {THREE.Object3D} root
 * @param {{ floorY?: number, settings?: object }} [options]
 */
export async function createPreviewRagdoll(root, options = {}) {
  if (!root) return null;
  root.updateMatrixWorld(true);
  const settings = normalizeCharacterRagdoll({
    ...DEFAULT_CHARACTER_RAGDOLL,
    ...(options.settings || {}),
    enabled: true,
  });
  const bones = resolveRagdollBones(root);
  const extents = measureRagdollWorldExtents(bones);
  const heightScale = ragdollHeightRadiusScale(extents?.height ?? RAGDOLL_REFERENCE_HEIGHT_M);
  const links = buildRagdollLinks(bones, {
    ...settings,
    // Hands optional noise; shoulders+arms are enough for a readable limp.
    includeHands: settings.includeHands === true,
    // Capsule radii follow live bone-world height (Armature 0.01 + import wrap).
    radiusScale: (Number(settings.radiusScale) || 1) * heightScale,
  });
  if (!bones.hips || links.length === 0) return null;

  await ensureRapier();
  // Floor in bone world space — never computePreviewBounds (that strips Meshy scale).
  const floorY = Number.isFinite(options.floorY)
    ? options.floorY
    : computeRagdollFloorY(bones, 0);
  const world = new RAPIER.World({ x: 0, y: -9.81 * settings.gravityScale, z: 0 });
  world.timestep = 1 / 60;
  // Impulse spherical joints stretch under strong death shove unless PGS runs hard —
  // that stretch shreds the skinned mesh into giant polys (looks like an “explosion”).
  world.integrationParameters.numSolverIterations = 24;
  world.integrationParameters.numInternalPgsIterations = 8;

  const floorHalf = Math.max(0.25, 0.2 * heightScale);
  const ground = world.createRigidBody(
    RAPIER.RigidBodyDesc.fixed().setTranslation(0, floorY - floorHalf, 0),
  );
  world.createCollider(
    RAPIER.ColliderDesc.cuboid(10, floorHalf, 10)
      .setFriction(Math.max(0.6, settings.floorFriction))
      .setRestitution(0)
      .setCollisionGroups(groundCollisionGroups()),
    ground,
  );

  const linDamp = THREE.MathUtils.clamp(settings.linearDamping, 0.05, 1.2);
  const angDamp = THREE.MathUtils.clamp(settings.angularDamping, 0.2, 2);
  const radiusMul = 0.95;
  const bodyCollision = settings.selfCollision === true;
  const useJointLimits = settings.jointLimits !== false;

  /** @type {Map<string, { key: string, bone: THREE.Bone, body: import('@dimforge/rapier3d-compat').RigidBody, bindScale: THREE.Vector3 }>} */
  const entries = new Map();
  const yUp = new THREE.Vector3(0, 1, 0);
  const tipLocal = new THREE.Vector3();
  const midLocal = new THREE.Vector3();
  const boneQuat = new THREE.Quaternion();
  const capsuleRot = new THREE.Quaternion();

  const ensureBody = (key, radius, density) => {
    if (entries.has(key)) return entries.get(key);
    const bone = bones[key];
    if (!bone) return null;

    const origin = boneWorldPos(bone);
    const tip = boneTipWorld(bone);
    bone.getWorldQuaternion(boneQuat);

    tipLocal.copy(tip).sub(origin).applyQuaternion(boneQuat.clone().invert());
    let length = tipLocal.length();
    if (length < 0.04) {
      length = 0.08;
      tipLocal.set(0, length, 0);
    }
    const dir = tipLocal.clone().normalize();
    const safeRadius = Math.min(radius * radiusMul, length * 0.28);
    const halfHeight = Math.max(0.006, (length * 0.5) - safeRadius);
    midLocal.copy(dir).multiplyScalar(length * 0.5);
    capsuleRot.setFromUnitVectors(yUp, dir);

    const torsoKey = key === 'hips' || key === 'spine' || key === 'spine1'
      || key === 'spine2' || key === 'neck' || key === 'head';
    const body = world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(origin.x, origin.y, origin.z)
        .setRotation({ x: boneQuat.x, y: boneQuat.y, z: boneQuat.z, w: boneQuat.w })
        .setLinearDamping(linDamp)
        .setAngularDamping(torsoKey ? Math.max(angDamp, 0.85) : angDamp)
        .setCcdEnabled(torsoKey)
        .setCanSleep(false),
    );

    const colliderDesc = length < 0.1
      ? RAPIER.ColliderDesc.ball(Math.max(safeRadius, 0.028))
      : RAPIER.ColliderDesc.capsule(halfHeight, safeRadius)
        .setTranslation(midLocal.x, midLocal.y, midLocal.z)
        .setRotation({
          x: capsuleRot.x,
          y: capsuleRot.y,
          z: capsuleRot.z,
          w: capsuleRot.w,
        });

    world.createCollider(
      colliderDesc
        .setFriction(settings.bodyFriction)
        .setRestitution(0)
        .setDensity(density * settings.densityScale)
        .setCollisionGroups(collisionGroupsForPart(key, bodyCollision)),
      body,
    );

    const entry = {
      key,
      bone,
      body,
      bindScale: bone.scale.clone(),
    };
    entries.set(key, entry);
    return entry;
  };

  for (const link of links) {
    ensureBody(link.parentKey, link.radius, link.density);
    ensureBody(link.childKey, link.radius * 0.92, Math.max(0.45, link.density * 0.9));
  }

  for (const link of links) {
    const parent = entries.get(link.parentKey);
    const child = entries.get(link.childKey);
    if (!parent || !child) continue;
    const jointWorld = boneWorldPos(child.bone);
    const anchor1 = worldToBodyLocal(parent.body, jointWorld);
    const anchor2 = { x: 0, y: 0, z: 0 };
    let params;
    if (link.joint === 'knee' || link.joint === 'elbow') {
      const axisWorld = ragdollHingeAxisWorld(link.joint, bones);
      const axisLocal = worldDirToBodyLocal(parent.body, axisWorld);
      params = RAPIER.JointData.revolute(anchor1, anchor2, axisLocal);
    } else {
      params = RAPIER.JointData.spherical(anchor1, anchor2);
    }
    const joint = world.createImpulseJoint(params, parent.body, child.body, true);
    joint.setContactsEnabled(false);
    if (
      useJointLimits
      && (link.joint === 'knee' || link.joint === 'elbow')
      && typeof joint.setLimits === 'function'
    ) {
      // Rest pose ≈ 0; allow a little hyperextension, block folding through the joint.
      joint.setLimits(-0.12, link.joint === 'knee' ? 2.15 : 2.35);
    }
  }

  // Hard length springs keep the torso from accordion-folding into the pelvis.
  // (Impulse ropes stretch; cannot mix multibody spine with impulse limbs on hips.)
  const addStaySpring = (parentKey, childKey, stiffness = 4500, damping = 70) => {
    const parent = entries.get(parentKey);
    const child = entries.get(childKey);
    if (!parent || !child) return;
    const a = parent.body.translation();
    const b = child.body.translation();
    const dist = Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
    if (!(dist > 0.05)) return;
    const spring = RAPIER.JointData.spring(
      dist,
      stiffness,
      damping,
      { x: 0, y: 0, z: 0 },
      { x: 0, y: 0, z: 0 },
    );
    const joint = world.createImpulseJoint(spring, parent.body, child.body, true);
    joint.setContactsEnabled(false);
  };
  addStaySpring('hips', 'spine2');
  addStaySpring('hips', 'head');
  addStaySpring('spine', 'spine2', 2800, 50);

  const impulseKey = resolveImpulseTargetKey(entries, settings.impulseTarget);
  const impulseEntry = impulseKey ? entries.get(impulseKey) : null;
  let pendingShove = Boolean(impulseEntry);
  const shove = resolveDeathImpulse(settings);
  const tor = settings.torqueStrength;

  const order = [];
  const seen = new Set();
  const visit = (key) => {
    if (!key || seen.has(key) || !entries.has(key)) return;
    seen.add(key);
    for (const link of links) {
      if (link.childKey === key) visit(link.parentKey);
    }
    order.push(entries.get(key));
  };
  for (const key of entries.keys()) visit(key);

  const skinned = [];
  root.traverse((obj) => {
    if (obj.isSkinnedMesh && obj.skeleton) skinned.push(obj.skeleton);
  });

  const scratch = {
    worldMat: new THREE.Matrix4(),
    localMat: new THREE.Matrix4(),
    invParent: new THREE.Matrix4(),
    worldScale: new THREE.Vector3(),
    junkScale: new THREE.Vector3(),
  };
  const pos = new THREE.Vector3();
  const quat = new THREE.Quaternion();

  const syncBones = () => {
    for (const entry of order) {
      const t = entry.body.translation();
      const r = entry.body.rotation();
      pos.set(t.x, t.y, t.z);
      quat.set(r.x, r.y, r.z, r.w);
      applyRagdollWorldPoseToBone(entry.bone, pos, quat, entry.bindScale, scratch);
    }
    root.updateMatrixWorld(true);
    for (const sk of skinned) sk.update();
  };

  let disposed = false;
  let frames = 0;
  return {
    boneCount: entries.size,
    step(dt) {
      if (disposed || !world) return;
      const steps = Math.min(2, Math.max(1, Math.round((dt || 1 / 60) * 60)));
      world.timestep = 1 / 60;
      for (let i = 0; i < steps; i += 1) world.step();
      frames += 1;
      if (pendingShove && frames >= 2 && impulseEntry) {
        pendingShove = false;
        impulseEntry.body.applyImpulse(shove, true);
        impulseEntry.body.applyTorqueImpulse({
          x: (Math.random() - 0.5) * tor,
          y: (Math.random() - 0.5) * tor * 0.5,
          z: (Math.random() - 0.5) * tor,
        }, true);
        for (const key of [
          'leftShoulder', 'rightShoulder',
          'leftUpperArm', 'rightUpperArm',
          'leftLowerArm', 'rightLowerArm',
        ]) {
          const arm = entries.get(key);
          if (!arm) continue;
          arm.body.applyImpulse({
            x: (Math.random() - 0.5) * 0.015,
            y: -0.03,
            z: (Math.random() - 0.5) * 0.015,
          }, true);
        }
      }
      syncBones();
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      world.free();
      entries.clear();
    },
  };
}
