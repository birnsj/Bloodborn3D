/**
 * Ragdoll rig setup: bone-name vocabulary, collision groups, bone resolution, link templates,
 * impulse / shot-trace resolution and world-extent measurement.
 *
 * Split out of previewRagdoll.js (file-size budget). No physics engine here: everything is
 * Three.js math over a skeleton, so it can be reasoned about and tested without Rapier.
 * previewRagdoll.js re-exports every name below, so existing imports keep working.
 */

import * as THREE from 'three';
import { humanRagdollJointRole, resolveRagdollLinkTemplate } from './ragdollHumanTemplate.js';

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
  const links = buildRagdollLinks(bones);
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
    // Hands follow the arms. Saved includeHands: false is ignored.
    return opts.includeArms !== false;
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
    const template = resolveRagdollLinkTemplate(parentKey, key, opts);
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
 * angle (natural variety; named aims stay exact).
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
  // Optional pre-baked unit XZ (Aim mode / continuous resolve).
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
      // Continuous circle — not snapped named aims — so random deaths do not feel scripted.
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
