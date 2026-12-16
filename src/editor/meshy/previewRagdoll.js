/**
 * Characters-preview ragdoll for humanoid Auto-rig skeletons.
 *
 * Supported naming (same vocabulary as adaptClipToSkeleton / detectSkeletonRig):
 * - Meshy meshyrig / Mixamo (+ mixamorig* prefix)
 * - Tripo-native (Hip / BoneRoot, Waist, L_/R_ limbs)
 * - Unity-like (LeftUpperArm / LeftUpperLeg) and Unreal-like (pelvis, thigh_l, …)
 *
 * meshyrig facts (from Meshy + our GLBs):
 * - Armature scale ~0.01 (cm bones → meter world)
 * - Spine: Hips → Spine02 → Spine01 → Spine → neck / LeftShoulder / RightShoulder
 *
 * Sim rules (keep simple until the limp looks right):
 * - Physics in bone world meters (Armature 0.01 + import height wrap included)
 * - Floor Y + capsule radii from that same bone space (not computePreviewBounds)
 * - Sync writes physics pos/rot into bones using parent world scale × bind local scale
 *   (unit-scale world compose tears Meshy skin / IBMs — “explode into polys”)
 * - Never bake Armature scale into bone.scale
 * - Selective body collision (limbs vs torso); contacts off between linked pairs
 * - Human template: hinged hips/shoulders/spine/knees/elbows/ankles
 * - Optional wireframe collision helpers (Show collision)
 */

import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import {
  DEFAULT_CHARACTER_RAGDOLL,
  normalizeCharacterRagdoll,
} from '../../characters/characterSchema.js';
import { ensureRapier } from '../../runtime/PhysicsWorld.js';
import {
  buildCharacterBasis,
  humanRagdollJointRole,
  lookupRagdollLinkTemplate,
  ragdollPartDensityMul,
  resolveHingeAxisWorld,
} from './ragdollHumanTemplate.js';

/**
 * Ragdoll part → bone name candidates (first match wins; see findRagdollBone).
 * Keep aligned with MIXAMO_CLIP_BONE_CANDIDATES in adaptClipToSkeleton.js.
 * Hip before BoneRoot so Tripo physics sits on the deforming pelvis, not the armature root.
 */
export const RAGDOLL_BONE_ALIASES = {
  hips: ['Hips', 'hips', 'mixamorigHips', 'Hip', 'Pelvis', 'pelvis', 'BoneRoot'],
  neck: ['Neck', 'neck', 'NeckTwist01', 'neck_01', 'mixamorigNeck'],
  head: ['Head', 'head', 'mixamorigHead'],
  leftUpperLeg: ['LeftUpLeg', 'LeftUpperLeg', 'L_Thigh', 'thigh_l', 'mixamorigLeftUpLeg'],
  leftLowerLeg: ['LeftLeg', 'LeftLowerLeg', 'L_Calf', 'calf_l', 'mixamorigLeftLeg'],
  leftFoot: ['LeftFoot', 'L_Foot', 'foot_l', 'mixamorigLeftFoot'],
  rightUpperLeg: ['RightUpLeg', 'RightUpperLeg', 'R_Thigh', 'thigh_r', 'mixamorigRightUpLeg'],
  rightLowerLeg: ['RightLeg', 'RightLowerLeg', 'R_Calf', 'calf_r', 'mixamorigRightLeg'],
  rightFoot: ['RightFoot', 'R_Foot', 'foot_r', 'mixamorigRightFoot'],
  leftShoulder: ['LeftShoulder', 'L_Clavicle', 'clavicle_l', 'mixamorigLeftShoulder'],
  leftUpperArm: ['LeftArm', 'LeftUpperArm', 'L_Upperarm', 'upperarm_l', 'mixamorigLeftArm'],
  leftLowerArm: ['LeftForeArm', 'LeftLowerArm', 'L_Forearm', 'lowerarm_l', 'mixamorigLeftForeArm'],
  leftHand: ['LeftHand', 'L_Hand', 'hand_l', 'mixamorigLeftHand'],
  rightShoulder: ['RightShoulder', 'R_Clavicle', 'clavicle_r', 'mixamorigRightShoulder'],
  rightUpperArm: ['RightArm', 'RightUpperArm', 'R_Upperarm', 'upperarm_r', 'mixamorigRightArm'],
  rightLowerArm: ['RightForeArm', 'RightLowerArm', 'R_Forearm', 'lowerarm_r', 'mixamorigRightForeArm'],
  rightHand: ['RightHand', 'R_Hand', 'hand_r', 'mixamorigRightHand'],
};

/** Radius (m) + density per part. */
export const LINK_RADIUS_DENSITY = Object.freeze({
  hips: [0.09, 1.7],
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
 * Collision filter: floor always; with bodyCollision, limbs hit torso and the
 * opposite side (L↔R). Same-side limb stacks and torso↔torso stay off — those
 * overlap in bind pose and explode the solver; jointed pairs already skip contacts.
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
  if (membership === RAGDOLL_GROUP_LIMB_L) {
    // Left limbs: floor + torso + right limbs (not other left parts).
    return packCollisionGroups(
      membership,
      RAGDOLL_GROUP_GROUND | RAGDOLL_GROUP_TORSO | RAGDOLL_GROUP_LIMB_R,
    );
  }
  // Right limbs: floor + torso + left limbs.
  return packCollisionGroups(
    membership,
    RAGDOLL_GROUP_GROUND | RAGDOLL_GROUP_TORSO | RAGDOLL_GROUP_LIMB_L,
  );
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

/**
 * Prefer candidates in list order (not scene traverse order) so Tripo `Hip`
 * wins over earlier `BoneRoot` when both exist.
 * @param {THREE.Object3D} root
 * @param {string[]} candidates
 * @returns {THREE.Bone|null}
 */
export function findRagdollBone(root, candidates) {
  if (!root || !candidates?.length) return null;
  for (const candidate of candidates) {
    let found = null;
    root.traverse((obj) => {
      if (found || !obj.isBone) return;
      if (boneNameMatchesAlias(obj.name || '', candidate)) found = obj;
    });
    if (found) return found;
  }
  return null;
}

export function isSpineBoneName(name) {
  const n = normalizeRagdollBoneName(name);
  if (/^chest$/i.test(n)) return true;
  // Tripo-native torso segment between Hip and Spine01.
  if (/^waist$/i.test(n)) return true;
  return /^spine/i.test(n);
}

/**
 * Why createPreviewRagdoll would return null (for UI feedback).
 * @param {THREE.Object3D} root
 * @returns {{ ok: true, hipsName: string, linkCount: number } | { ok: false, reason: string }}
 */
export function diagnoseRagdollSetup(root) {
  if (!root) {
    return { ok: false, reason: 'No mesh loaded for ragdoll.' };
  }
  const bones = resolveRagdollBones(root);
  if (!bones.hips) {
    return {
      ok: false,
      reason: 'Ragdoll needs a humanoid hips bone (Mixamo/Meshy Hips, Tripo Hip/BoneRoot, or Pelvis). '
        + 'This skeleton does not match those names — re-rig with Spec = Mixamo, or use a supported Auto-rig.',
    };
  }
  const links = buildRagdollLinks(bones, { includeHands: false });
  if (links.length === 0) {
    return {
      ok: false,
      reason: `Found hips (${bones.hips.name}) but no spine/limb links to simulate. `
        + 'The skeleton may be incomplete.',
    };
  }
  return { ok: true, hipsName: bones.hips.name, linkCount: links.length };
}

/**
 * meshyrig: Hips → Spine02 → Spine01 → Spine
 * Mixamo fallback: Hips → Spine → Spine1 → Spine2
 * Tripo-native: Hip → Waist → Spine01 → …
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
  return humanRagdollJointRole(parentKey, childKey);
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
    const template = lookupRagdollLinkTemplate(parentKey, key);
    links.push({
      parentKey,
      childKey: key,
      radius: radius * radiusScale,
      density: density * densityScale,
      joint: ragdollJointKind(parentKey, key),
      template,
    });
  }
  return links;
}

/**
 * World-XZ shove from impulse aim. Diagonals are normalized so strength matches cardinals.
 * `drop` = no horizontal shove (gravity only). `random` / unknown → continuous random XZ
 * angle (natural variety; pad cells stay exact).
 *
 * Preview camera sits on −Z looking at the face (mesh faces −Z after play orient). Pad
 * **forward** shoves +Z (away from the camera / into the scene) so a frontal shot knocks
 * them back; the red shot-trace is drawn incoming along this same vector.
 */
export function resolveDeathImpulse(settings, rng = Math.random) {
  const imp = Number(settings.impulseStrength) || 0;
  const up = Number.isFinite(settings.impulseUpBias) ? settings.impulseUpBias : 0.35;
  const y = Math.max(0, imp * up);
  let x = 0;
  let z = 0;
  const aim = settings.impulseAim;
  // Optional pre-baked unit XZ (from Random / continuous resolve).
  if (
    Number.isFinite(settings.shoveDirX)
    && Number.isFinite(settings.shoveDirZ)
    && aim !== 'drop'
  ) {
    const len = Math.hypot(settings.shoveDirX, settings.shoveDirZ);
    if (len > 1e-8) {
      x = (settings.shoveDirX / len) * imp;
      z = (settings.shoveDirZ / len) * imp;
      return { x, y, z };
    }
  }
  switch (aim) {
    case 'drop':
      return { x: 0, y, z: 0 };
    case 'forward': z = imp; break;
    case 'back': z = -imp; break;
    case 'left': x = -imp; break;
    case 'right': x = imp; break;
    case 'forwardLeft': x = -imp; z = imp; break;
    case 'forwardRight': x = imp; z = imp; break;
    case 'backLeft': x = -imp; z = -imp; break;
    case 'backRight': x = imp; z = -imp; break;
    default: {
      // Continuous circle — not the 8 pad cells — so random deaths do not feel scripted.
      const angle = Number(rng()) * Math.PI * 2;
      x = Math.cos(angle) * imp;
      z = Math.sin(angle) * imp;
      break;
    }
  }
  const horiz = Math.hypot(x, z);
  if (horiz > 1e-8 && imp > 0) {
    const s = imp / horiz;
    x *= s;
    z *= s;
  }
  return { x, y, z };
}

/** Preference order for impulse / shot-trace body parts. */
export function impulseTargetPreference(target) {
  if (target === 'chest') return ['spine2', 'spine1', 'spine', 'hips'];
  if (target === 'head') return ['head', 'neck', 'spine2', 'spine1', 'spine', 'hips'];
  if (target === 'leftArm') {
    return ['leftUpperArm', 'leftLowerArm', 'leftShoulder', 'leftHand', 'spine2', 'hips'];
  }
  if (target === 'rightArm') {
    return ['rightUpperArm', 'rightLowerArm', 'rightShoulder', 'rightHand', 'spine2', 'hips'];
  }
  if (target === 'leftHand') {
    return ['leftHand', 'leftLowerArm', 'leftUpperArm', 'leftShoulder', 'spine2', 'hips'];
  }
  if (target === 'rightHand') {
    return ['rightHand', 'rightLowerArm', 'rightUpperArm', 'rightShoulder', 'spine2', 'hips'];
  }
  if (target === 'leftLeg') return ['leftUpperLeg', 'leftLowerLeg', 'leftFoot', 'hips'];
  if (target === 'rightLeg') return ['rightUpperLeg', 'rightLowerLeg', 'rightFoot', 'hips'];
  if (target === 'leftFoot') return ['leftFoot', 'leftLowerLeg', 'leftUpperLeg', 'hips'];
  if (target === 'rightFoot') return ['rightFoot', 'rightLowerLeg', 'rightUpperLeg', 'hips'];
  return ['hips', 'spine', 'spine1', 'spine2'];
}

export function resolveImpulseTargetKey(entries, target) {
  for (const key of impulseTargetPreference(target)) {
    if (entries.has(key)) return key;
  }
  return null;
}

/**
 * Flatten a camera look vector to a unit world-XZ shove direction.
 * Nearly vertical looks fall back to `{ x: 0, z: 1 }` (into the scene).
 * @param {{ x?: number, y?: number, z?: number } | null | undefined} look
 * @param {{ x: number, z: number }} [fallback]
 * @returns {{ x: number, z: number }}
 */
export function flattenCameraLookToXZ(look, fallback = { x: 0, z: 1 }) {
  const x = Number(look?.x) || 0;
  const z = Number(look?.z) || 0;
  const len = Math.hypot(x, z);
  if (len < 1e-6) {
    return { x: fallback.x, z: fallback.z };
  }
  return { x: x / len, z: z / len };
}

/**
 * Unit aim vector for the shot-trace helper. Returns null when aim is unset/random
 * (no single direction to draw). Drop is vertical (up bias).
 * @returns {{ x: number, y: number, z: number } | null}
 */
export function resolveShotTraceDirection(settings) {
  const aim = settings?.impulseAim;
  if (!aim || aim === 'random') return null;
  const strength = Math.max(0.05, Number(settings?.impulseStrength) || 0.12);
  const vec = resolveDeathImpulse({
    impulseStrength: strength,
    impulseUpBias: Number.isFinite(settings?.impulseUpBias) ? settings.impulseUpBias : 0.35,
    impulseAim: aim,
  });
  const len = Math.hypot(vec.x, vec.y, vec.z);
  if (len < 1e-8) return null;
  return { x: vec.x / len, y: vec.y / len, z: vec.z / len };
}

/**
 * Bone to anchor the shot-trace line (standing pose).
 * @param {Record<string, THREE.Bone|null|undefined>} bones
 * @param {string} [impulseTarget]
 */
export function resolveShotTraceBone(bones, impulseTarget = 'hips') {
  if (!bones || typeof bones !== 'object') return null;
  for (const key of impulseTargetPreference(impulseTarget)) {
    if (bones[key]) return bones[key];
  }
  return bones.hips || null;
}

export function boneWorldPos(bone, target = new THREE.Vector3()) {
  return bone.getWorldPosition(target);
}

/** World tip of a bone segment (first child bone, or a short local +Y fallback). */
export function boneTipWorld(bone, fallbackLength = 0.12) {
  const childBone = bone.children.find((c) => c.isBone);
  if (childBone) return boneWorldPos(childBone);
  const p = boneWorldPos(bone);
  const q = bone.getWorldQuaternion(new THREE.Quaternion());
  // fallbackLength is meters in *world* space (already includes Armature / import scale).
  return p.clone().add(new THREE.Vector3(0, fallbackLength, 0).applyQuaternion(q));
}

/** Total ragdoll mass (kg) at densityScale 1. */
export const RAGDOLL_BODY_MASS_KG = 72;
/** Shove: m/s of velocity given to the target body per unit of `impulseStrength`. */
export const RAGDOLL_SHOVE_SPEED_PER_UNIT = 84;
/** Tumble: rad/s of angular velocity given to the target body per unit of `torqueStrength`. */
export const RAGDOLL_TUMBLE_SPIN_PER_UNIT = 180;
/**
 * Extra angular-velocity bleed for the first N fixed steps (muscle tone dying off).
 * Cuts limb spaghetti without stiffening the settled corpse.
 */
export const RAGDOLL_SETTLE_FRAMES = 48;
export const RAGDOLL_SETTLE_ANG_DRAG = 0.9;
/** After a hit, limp is "done" when hips/chest stay under this for SETTLE_STILL_SECONDS. */
export const RAGDOLL_SETTLE_STILL_SPEED = 0.28;
/** Default Sim length — seconds nearly still after a hit before auto-Reset. */
export const RAGDOLL_SETTLE_STILL_SECONDS = 1;

/**
 * Rescale every collider density so the sum of body masses equals `targetKg`.
 * @param {Map<string, { body: import('@dimforge/rapier3d-compat').RigidBody }>} entries
 */
export function normalizeRagdollMass(entries, targetKg) {
  let total = 0;
  for (const e of entries.values()) total += e.body.mass();
  if (!(total > 0) || !(targetKg > 0)) return 1;
  const factor = targetKg / total;
  for (const e of entries.values()) {
    for (let i = 0; i < e.body.numColliders(); i += 1) {
      const col = e.body.collider(i);
      col.setDensity(col.density() * factor);
    }
    e.body.recomputeMassPropertiesFromColliders();
  }
  return factor;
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
 * Give both bodies the same joint reference frame (X = hinge axis) as seen in the spawn pose,
 * so the hinge angle starts at 0 and limits are relative to that pose.
 */
function alignHingeZeroToSpawnPose(joint, parentBody, childBody, anchor1, anchor2, axisWorld) {
  const frame = new THREE.Quaternion().setFromUnitVectors(
    new THREE.Vector3(1, 0, 0),
    axisWorld.clone().normalize(),
  );
  const local = (body) => {
    const r = body.rotation();
    const q = new THREE.Quaternion(r.x, r.y, r.z, r.w).invert().multiply(frame);
    return { x: q.x, y: q.y, z: q.z, w: q.w };
  };
  joint.setLocalFrame1(anchor1, local(parentBody));
  joint.setLocalFrame2(anchor2, local(childBody));
}

/**
 * Hinge axis in world space for knee/elbow (character-right / character-forward from hips).
 * @param {'knee'|'elbow'} kind
 * @param {Record<string, THREE.Bone|null>} bones
 */
/**
 * @deprecated Prefer resolveHingeAxisWorld via ragdollHumanTemplate.
 * Kept for older call sites / tests.
 */
export function ragdollHingeAxisWorld(kind, bones) {
  const basis = buildCharacterBasis(bones?.hips);
  const role = kind === 'elbow' ? 'elbow' : 'knee';
  return resolveHingeAxisWorld(
    { kind: 'revolute', role, axis: role === 'elbow' ? 'characterForward' : 'characterRight' },
    basis,
  );
}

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
 * Used by Show collision while Enable is on but Apply has not started the limp.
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
    includeHands: cfg.includeHands === true,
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
  // Impulse aim / strength / target are live hit params — changing them must not
  // rebuild the limp (Punch / Kick / direction pad apply via applyHit or Restart).
  return [
    s.gravityScale,
    s.radiusScale,
    s.densityScale,
    s.linearDamping,
    s.angularDamping,
    s.floorFriction,
    s.bodyFriction,
    s.restitution,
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
 * @param {{ floorY?: number, settings?: object, onSettled?: (() => void)|null }} [options]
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
  const basis = buildCharacterBasis(bones.hips);
  // Floor in bone world space — never computePreviewBounds (that strips Meshy scale).
  const floorY = Number.isFinite(options.floorY)
    ? options.floorY
    : computeRagdollFloorY(bones, 0);
  const world = new RAPIER.World({ x: 0, y: -9.81 * settings.gravityScale, z: 0 });
  world.timestep = 1 / 60;
  // Impulse joints stretch under strong death shove unless PGS runs hard.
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

  const linDamp = THREE.MathUtils.clamp(settings.linearDamping, 0.05, 2);
  const angDamp = THREE.MathUtils.clamp(settings.angularDamping, 0.2, 4);
  // Slightly slim vs bone length so limb↔torso hits at the armpit/hip are less sticky.
  const radiusMul = 0.82;
  const lengthMul = 0.88;
  const bodyCollision = settings.selfCollision !== false;
  const useJointLimits = settings.jointLimits !== false;
  if (bodyCollision) {
    world.integrationParameters.numSolverIterations = Math.max(
      world.integrationParameters.numSolverIterations,
      28,
    );
  }

  /** @type {Map<string, {
   *   key: string,
   *   bone: THREE.Bone,
   *   body: import('@dimforge/rapier3d-compat').RigidBody,
   *   bindScale: THREE.Vector3,
   *   helperShape: object,
   * }>} */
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
    length *= lengthMul;
    tipLocal.setLength(length);
    const dir = tipLocal.clone().normalize();
    const safeRadius = Math.min(radius * radiusMul, length * 0.24);
    const halfHeight = Math.max(0.006, (length * 0.5) - safeRadius);
    midLocal.copy(dir).multiplyScalar(length * 0.5);
    capsuleRot.setFromUnitVectors(yUp, dir);

    const torsoKey = key === 'hips' || key === 'spine' || key === 'spine1'
      || key === 'spine2' || key === 'neck' || key === 'head';
    const armKey = key === 'leftShoulder' || key === 'rightShoulder'
      || key === 'leftUpperArm' || key === 'rightUpperArm'
      || key === 'leftLowerArm' || key === 'rightLowerArm'
      || key === 'leftHand' || key === 'rightHand';
    const hipLimb = key === 'leftUpperLeg' || key === 'rightUpperLeg'
      || key === 'leftShoulder' || key === 'rightShoulder'
      || key === 'leftUpperArm' || key === 'rightUpperArm';
    const densityMul = ragdollPartDensityMul(key);
    // Torso needs heavy drag so hips cannot whip the chest into a ball.
    // Arms get strong drag so hard shoves do not windmill hands behind the head.
    const partAng = torsoKey
      ? Math.max(angDamp * 1.45, 1.85)
      : armKey
        ? Math.max(angDamp * 2.15, 2.35)
        : hipLimb
          ? Math.max(angDamp * 1.15, 1.35)
          : Math.max(angDamp, 0.95);
    const body = world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(origin.x, origin.y, origin.z)
        .setRotation({ x: boneQuat.x, y: boneQuat.y, z: boneQuat.z, w: boneQuat.w })
        .setLinearDamping(linDamp)
        .setAngularDamping(partAng)
        .setCcdEnabled(true)
        .setCanSleep(false),
    );

    const useBall = length < 0.1;
    const ballR = Math.max(safeRadius, 0.028);
    const colliderDesc = useBall
      ? RAPIER.ColliderDesc.ball(ballR)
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
        .setDensity(density * densityMul * settings.densityScale)
        .setCollisionGroups(collisionGroupsForPart(key, bodyCollision)),
      body,
    );

    const helperShape = useBall
      ? { key, shape: 'ball', radius: ballR }
      : {
        key,
        shape: 'capsule',
        radius: safeRadius,
        halfHeight,
        midLocal: midLocal.clone(),
        capsuleRot: capsuleRot.clone(),
      };

    const entry = {
      key,
      bone,
      body,
      bindScale: bone.scale.clone(),
      helperShape,
    };
    entries.set(key, entry);
    return entry;
  };

  for (const link of links) {
    ensureBody(link.parentKey, link.radius, link.density);
    ensureBody(link.childKey, link.radius * 0.92, Math.max(0.45, link.density * 0.9));
  }

  // Hips may only appear as a parent — ensure it exists for helpers / impulse.
  if (bones.hips && !entries.has('hips')) {
    const [hipsR, hipsD] = LINK_RADIUS_DENSITY.spine || [0.08, 1.6];
    ensureBody('hips', hipsR * (Number(settings.radiusScale) || 1) * heightScale, hipsD);
  }

  // Capsule volumes × ~1 kg/m³ gave a 14 g "person": any shove or stiff spring then launched it
  // at tens of m/s. Normalize to a human-scale mass so impulses/springs behave like a body.
  normalizeRagdollMass(entries, RAGDOLL_BODY_MASS_KG * (Number(settings.densityScale) || 1));

  for (const link of links) {
    const parent = entries.get(link.parentKey);
    const child = entries.get(link.childKey);
    if (!parent || !child) continue;
    const jointWorld = boneWorldPos(child.bone);
    const anchor1 = worldToBodyLocal(parent.body, jointWorld);
    const anchor2 = { x: 0, y: 0, z: 0 };
    const template = link.template || lookupRagdollLinkTemplate(link.parentKey, link.childKey);
    let params;
    let hingeAxisWorld = null;
    if (template.kind === 'revolute') {
      const parentOrigin = boneWorldPos(parent.bone);
      const childOrigin = boneWorldPos(child.bone);
      const tip = boneTipWorld(child.bone);
      const limbDir = childOrigin.clone().sub(parentOrigin);
      const nextDir = tip.clone().sub(childOrigin);
      const axisWorld = resolveHingeAxisWorld(template, basis, limbDir, nextDir);
      // Same world axis expressed per body (child bones are rotated vs parent); passing one
      // local vector to both bodies misaligned the hinge and the solver snapped it at t=0.
      params = RAPIER.JointData.revoluteWithAxes(
        anchor1,
        anchor2,
        worldDirToBodyLocal(parent.body, axisWorld),
        worldDirToBodyLocal(child.body, axisWorld),
      );
      hingeAxisWorld = axisWorld;
    } else {
      params = RAPIER.JointData.spherical(anchor1, anchor2);
    }
    const joint = world.createImpulseJoint(params, parent.body, child.body, true);
    joint.setContactsEnabled(false);
    if (hingeAxisWorld) {
      // Pin the hinge's zero angle to the pose we spawn in, so limits are measured from the
      // straight limb instead of an arbitrary roll between the two bone frames.
      alignHingeZeroToSpawnPose(joint, parent.body, child.body, anchor1, anchor2, hingeAxisWorld);
    }
    if (
      useJointLimits
      && template.kind === 'revolute'
      && typeof joint.setLimits === 'function'
    ) {
      const lo = Number.isFinite(template.limitMin) ? template.limitMin : -0.12;
      const hi = Number.isFinite(template.limitMax) ? template.limitMax : 2.6;
      joint.setLimits(lo, hi);
    }
  }

  // Mild torso length stays only — limb ranges come from hinged human joints now.
  const addStaySpring = (parentKey, childKey, stiffness, damping) => {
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
  addStaySpring('hips', 'spine2', 14000, 320);
  addStaySpring('hips', 'head', 10000, 280);
  addStaySpring('spine', 'spine2', 9000, 240);
  addStaySpring('hips', 'spine', 8000, 220);
  addStaySpring('spine2', 'head', 7000, 200);
  // Crotch / shoulders: contacts off so L↔R self-collision does not explode at bind.
  addStaySpring('leftUpperLeg', 'rightUpperLeg', 600, 100);
  addStaySpring('leftShoulder', 'rightShoulder', 400, 80);
  // Mild arm stays resist overhead fold when joint limits alone are not enough.
  addStaySpring('spine2', 'leftUpperArm', 1200, 180);
  addStaySpring('spine2', 'rightUpperArm', 1200, 180);
  addStaySpring('spine2', 'leftLowerArm', 700, 140);
  addStaySpring('spine2', 'rightLowerArm', 700, 140);

  const helperShapes = [...entries.values()].map((e) => e.helperShape).filter(Boolean);
  const helpers = createRagdollCollisionHelperGroup(helperShapes, { floorY, floorHalf });
  const helperPivots = new Map();
  helpers.traverse((obj) => {
    const key = obj.userData?.ragdollPartKey;
    if (key && obj.parent === helpers) helperPivots.set(key, obj);
  });
  // Pose helpers immediately — they stay at the origin until the first step otherwise
  // and are easy to miss (or look "broken") when Show collision is on.
  for (const [key, entry] of entries) {
    const pivot = helperPivots.get(key);
    if (!pivot) continue;
    const t = entry.body.translation();
    const r = entry.body.rotation();
    pivot.position.set(t.x, t.y, t.z);
    pivot.quaternion.set(r.x, r.y, r.z, r.w);
  }
  helpers.visible = true;

  // Enable / Restart arm the limp only — Punch / Kick / … call applyHit → deliverShove.
  const onSettled = typeof options.onSettled === 'function' ? options.onSettled : null;
  /** Re-armed after each hit; fires once when motion stays still ~1s. */
  let settleArmed = false;
  let settleStillAccum = 0;
  let settledFired = false;
  // Gentle tumble around the shove side-axis (not random XYZ spin).
  // Random hits get a small yaw/noise so deaths do not look identical.
  const tumbleFromShove = (shoveVec, torque, { naturalNoise = false } = {}) => {
    if (!(torque > 0)) return { x: 0, y: 0, z: 0 };
    const sx = shoveVec.x;
    const sz = shoveVec.z;
    const len = Math.hypot(sx, sz);
    if (len < 1e-6) {
      return {
        x: torque * 0.35,
        y: naturalNoise ? torque * (Math.random() - 0.5) * 0.15 : 0,
        z: 0,
      };
    }
    // Perpendicular in XZ → pitch/roll tumble without yaw spaghetti.
    const tx = (-sz / len) * torque;
    const tz = (sx / len) * torque;
    if (!naturalNoise) return { x: tx, y: 0, z: tz };
    const n = torque * 0.18;
    return {
      x: tx + (Math.random() - 0.5) * n,
      y: (Math.random() - 0.5) * n * 0.35,
      z: tz + (Math.random() - 0.5) * n,
    };
  };

  const mergeHitCfg = (hitSettings = null) => {
    const cfg = hitSettings && typeof hitSettings === 'object'
      ? { ...settings, ...hitSettings }
      : { ...settings };
    // Unset / random pad → keep continuous random in resolveDeathImpulse
    // (do not snap to the 8 compass cells).
    if (!cfg.impulseAim) cfg.impulseAim = 'random';
    return cfg;
  };

  let settleStillSeconds = THREE.MathUtils.clamp(
    Number(settings.settleStillSeconds) || RAGDOLL_SETTLE_STILL_SECONDS,
    0.25,
    8,
  );

  /** Frame index when the last shove landed — settle watch starts after this. */
  let shoveFrame = -1;

  const deliverShove = (hitSettings = null) => {
    if (disposed) return false;
    const cfg = mergeHitCfg(hitSettings);
    const key = resolveImpulseTargetKey(entries, cfg.impulseTarget);
    const primary = key ? entries.get(key) : null;
    const hips = entries.get('hips');
    if (!primary && !hips) return false;
    settleArmed = true;
    settleStillAccum = 0;
    settledFired = false;
    shoveFrame = frames;
    const isRandomAim = !cfg.impulseAim || cfg.impulseAim === 'random';
    const shoveVec = resolveDeathImpulse(cfg);
    const torqueAmt = Number(cfg.torqueStrength) || 0;
    const tumble = tumbleFromShove(shoveVec, torqueAmt, { naturalNoise: isRandomAim });
    const applyLinearShove = (entry, scale) => {
      if (!entry || !(scale > 0)) return;
      const speed = RAGDOLL_SHOVE_SPEED_PER_UNIT * scale;
      // Direct velocity kick — readable direction even when joints soak an impulse.
      try { entry.body.wakeUp?.(); } catch { /* older builds */ }
      const v = entry.body.linvel();
      entry.body.setLinvel(
        {
          x: v.x + shoveVec.x * speed,
          y: v.y + shoveVec.y * speed,
          z: v.z + shoveVec.z * speed,
        },
        true,
      );
      const m = entry.body.mass();
      entry.body.applyImpulse(
        {
          x: shoveVec.x * m * speed * 0.35,
          y: shoveVec.y * m * speed * 0.35,
          z: shoveVec.z * m * speed * 0.35,
        },
        true,
      );
    };
    // Primary-first: Body part owns the hit; hips only get a small residual so the
    // whole figure still translates a little (head/arm/leg/foot reads as local).
    if (primary) applyLinearShove(primary, key === 'hips' ? 1 : 0.9);
    else if (hips) applyLinearShove(hips, 1);
    if (hips && primary && primary !== hips) applyLinearShove(hips, 0.12);
    // Head hits: a touch of chest so the neck does not shear alone.
    if (key === 'head') {
      const chest = entries.get('spine2') || entries.get('spine1') || entries.get('spine');
      if (chest && chest !== primary && chest !== hips) {
        applyLinearShove(chest, 0.08);
      }
    }
    const torqueBody = primary || hips;
    if (torqueAmt > 0 && torqueBody) {
      const pi = torqueBody.body.principalInertia();
      const inertia = Math.max(1e-6, (pi.x + pi.y + pi.z) / 3);
      const k = inertia * RAGDOLL_TUMBLE_SPIN_PER_UNIT;
      torqueBody.body.applyTorqueImpulse(
        { x: tumble.x * k, y: tumble.y * k, z: tumble.z * k },
        true,
      );
    }
    return true;
  };

  let simSpeed = THREE.MathUtils.clamp(Number(settings.simulationSpeed) || 1, 0.05, 2);
  let timeAccum = 0;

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
      const pivot = helperPivots.get(entry.key);
      if (pivot) {
        pivot.position.copy(pos);
        pivot.quaternion.copy(quat);
      }
    }
    root.updateMatrixWorld(true);
    for (const sk of skinned) sk.update();
  };

  let disposed = false;
  let frames = 0;
  let helpersVisible = true;
  return {
    boneCount: entries.size,
    helpers,
    /** Read-only body state for tests / diagnostics (key -> mass, position, speed). */
    debugSnapshot() {
      const out = {};
      if (disposed) return out;
      for (const [key, e] of entries) {
        const t = e.body.translation();
        const v = e.body.linvel();
        out[key] = {
          mass: e.body.mass(),
          pos: [t.x, t.y, t.z],
          speed: Math.hypot(v.x, v.y, v.z),
        };
      }
      return out;
    },
    setHelpersVisible(visible) {
      helpersVisible = Boolean(visible);
      helpers.visible = helpersVisible;
      // Pivots / meshes can retain a stale hidden flag after a raced rebuild.
      helpers.traverse((obj) => {
        if (obj === helpers) return;
        if (obj.isMesh || obj.isGroup) obj.visible = helpersVisible;
      });
      // Floor should follow the group flag even when part pivots were toggled.
      const floor = helpers.getObjectByName('bbRagdollColFloor');
      if (floor) floor.visible = helpersVisible;
    },
    setSimulationSpeed(speed) {
      if (disposed) return;
      const n = Number(speed);
      simSpeed = THREE.MathUtils.clamp(Number.isFinite(n) && n > 0 ? n : 1, 0.05, 2);
    },
    /** Live Sim length — seconds nearly still after a hit before auto-Reset. */
    setSettleStillSeconds(seconds) {
      if (disposed) return;
      const n = Number(seconds);
      settleStillSeconds = THREE.MathUtils.clamp(
        Number.isFinite(n) && n > 0 ? n : RAGDOLL_SETTLE_STILL_SECONDS,
        0.25,
        8,
      );
    },
    /**
     * Apply a directed hit using current (or override) aim / target / strength.
     * Used by Punch / Kick / Pistol / Shotgun (and live direction nudges).
     */
    applyHit(hitSettings = null) {
      return deliverShove(hitSettings);
    },
    /** Allow settle auto-reset after Enable (drop-only limp) without a hit. */
    armSettleWatch() {
      settleArmed = true;
      settleStillAccum = 0;
      settledFired = false;
    },
    step(dt) {
      if (disposed || !world) return;
      try {
        const fixed = 1 / 60;
        const frameDt = Number(dt);
        timeAccum += Math.max(0, Number.isFinite(frameDt) ? frameDt : fixed) * simSpeed;
        // Cap catch-up so a huge scrub / tab-focus spike cannot explode the solver.
        if (timeAccum > fixed * 8) timeAccum = fixed * 8;
        let n = 0;
        world.timestep = fixed;
        while (timeAccum >= fixed && n < 8) {
          if (disposed) return;
          world.step();
          timeAccum -= fixed;
          n += 1;
          frames += 1;
          // Early-fall angular bleed ≈ dying muscle tone (limbs stop looking like string puppets).
          if (frames > 0 && frames <= RAGDOLL_SETTLE_FRAMES) {
            const drag = RAGDOLL_SETTLE_ANG_DRAG;
            for (const e of entries.values()) {
              const w = e.body.angvel();
              e.body.setAngvel(
                { x: w.x * drag, y: w.y * drag, z: w.z * drag },
                false,
              );
            }
          }
          // After a hit, reset when torso is nearly still for ~1s (ignore fidgety limb spin).
          // Wait relative to the shove frame so a late-delivered hit is not settled away.
          if (
            settleArmed
            && !settledFired
            && shoveFrame >= 0
            && frames > shoveFrame + RAGDOLL_SETTLE_FRAMES
          ) {
            const torso = entries.get('hips')
              || entries.get('spine2')
              || entries.get('spine1')
              || entries.get('spine');
            let speed = 0;
            if (torso) {
              const v = torso.body.linvel();
              const w = torso.body.angvel();
              speed = Math.hypot(v.x, v.y, v.z) + Math.hypot(w.x, w.y, w.z) * 0.25;
            }
            if (speed < RAGDOLL_SETTLE_STILL_SPEED) {
              settleStillAccum += fixed;
              if (settleStillAccum >= settleStillSeconds) {
                settledFired = true;
                settleArmed = false;
                // Defer so React setState is not inside the physics step / rAF.
                queueMicrotask(() => {
                  if (disposed) return;
                  try { onSettled?.(); } catch { /* ignore */ }
                });
              }
            } else {
              settleStillAccum = 0;
            }
          }
        }
        if (n > 0 && !disposed) syncBones();
      } catch {
        // Avoid taking down the Characters workspace if Rapier rejects a mid-dispose step.
      }
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      try {
        if (helpers.parent) helpers.parent.remove(helpers);
        disposeRagdollCollisionHelperGroup(helpers);
      } catch {
        /* ignore helper teardown */
      }
      try {
        world.free();
      } catch {
        /* ignore */
      }
      entries.clear();
    },
  };
}
