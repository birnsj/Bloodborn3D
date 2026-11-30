/**
 * Meshyrig human joint template — character-local axes, hinge limits, mass bias.
 * Engine-neutral (Three vectors only for basis math). No Rapier / React.
 */

import * as THREE from 'three';

/** @typedef {'revolute'|'spherical'} RagdollJointKind */
/** @typedef {'characterRight'|'characterForward'|'limbBinormal'} RagdollAxisRecipe */
/** @typedef {'left'|'right'|'center'} RagdollSide */

/**
 * @typedef {{
 *   kind: RagdollJointKind,
 *   axis?: RagdollAxisRecipe,
 *   limitMin?: number,
 *   limitMax?: number,
 *   side?: RagdollSide,
 *   role?: 'knee'|'elbow'|'ankle'|'spineBend'|'ball',
 * }} RagdollLinkTemplate
 */

/** Density multipliers vs authored capsule density (hips/torso heavy). */
export const RAGDOLL_PART_DENSITY_MUL = Object.freeze({
  hips: 1.45,
  spine: 1.35,
  spine1: 1.25,
  spine2: 1.2,
  neck: 0.7,
  head: 0.85,
  leftShoulder: 0.75,
  rightShoulder: 0.75,
  leftUpperArm: 0.8,
  rightUpperArm: 0.8,
  leftLowerArm: 0.65,
  rightLowerArm: 0.65,
  leftHand: 0.45,
  rightHand: 0.45,
  leftUpperLeg: 1.15,
  rightUpperLeg: 1.15,
  leftLowerLeg: 0.9,
  rightLowerLeg: 0.9,
  leftFoot: 0.55,
  rightFoot: 0.55,
});

/**
 * Joint recipe keyed by `parentKey>childKey`.
 * @type {Record<string, RagdollLinkTemplate>}
 */
export const RAGDOLL_LINK_TEMPLATES = Object.freeze({
  // Narrow spine bands — wide limits let the torso fold into a ball on impact.
  'hips>spine': {
    kind: 'revolute',
    axis: 'characterRight',
    limitMin: -0.2,
    limitMax: 0.45,
    side: 'center',
    role: 'spineBend',
  },
  'spine>spine1': {
    kind: 'revolute',
    axis: 'characterRight',
    limitMin: -0.25,
    limitMax: 0.5,
    side: 'center',
    role: 'spineBend',
  },
  'spine1>spine2': {
    kind: 'revolute',
    axis: 'characterRight',
    limitMin: -0.25,
    limitMax: 0.5,
    side: 'center',
    role: 'spineBend',
  },
  'spine>spine2': {
    kind: 'revolute',
    axis: 'characterRight',
    limitMin: -0.25,
    limitMax: 0.5,
    side: 'center',
    role: 'spineBend',
  },
  'spine2>neck': { kind: 'spherical', role: 'ball', side: 'center' },
  'neck>head': { kind: 'spherical', role: 'ball', side: 'center' },
  'spine2>head': { kind: 'spherical', role: 'ball', side: 'center' },
  'spine>neck': { kind: 'spherical', role: 'ball', side: 'center' },
  'spine2>leftShoulder': { kind: 'spherical', role: 'ball', side: 'left' },
  'spine2>rightShoulder': { kind: 'spherical', role: 'ball', side: 'right' },
  'spine2>leftUpperArm': { kind: 'spherical', role: 'ball', side: 'left' },
  'spine2>rightUpperArm': { kind: 'spherical', role: 'ball', side: 'right' },
  'leftShoulder>leftUpperArm': { kind: 'spherical', role: 'ball', side: 'left' },
  'rightShoulder>rightUpperArm': { kind: 'spherical', role: 'ball', side: 'right' },
  'leftUpperArm>leftLowerArm': {
    kind: 'revolute',
    axis: 'characterForward',
    limitMin: -0.12,
    limitMax: 2.35,
    side: 'left',
    role: 'elbow',
  },
  'rightUpperArm>rightLowerArm': {
    kind: 'revolute',
    axis: 'characterForward',
    limitMin: -0.12,
    limitMax: 2.35,
    side: 'right',
    role: 'elbow',
  },
  'leftLowerArm>leftHand': { kind: 'spherical', role: 'ball', side: 'left' },
  'rightLowerArm>rightHand': { kind: 'spherical', role: 'ball', side: 'right' },
  'hips>leftUpperLeg': { kind: 'spherical', role: 'ball', side: 'left' },
  'hips>rightUpperLeg': { kind: 'spherical', role: 'ball', side: 'right' },
  'leftUpperLeg>leftLowerLeg': {
    kind: 'revolute',
    axis: 'characterRight',
    limitMin: -0.12,
    limitMax: 2.15,
    side: 'left',
    role: 'knee',
  },
  'rightUpperLeg>rightLowerLeg': {
    kind: 'revolute',
    axis: 'characterRight',
    limitMin: -0.12,
    limitMax: 2.15,
    side: 'right',
    role: 'knee',
  },
  'leftLowerLeg>leftFoot': {
    kind: 'revolute',
    axis: 'characterRight',
    limitMin: -0.7,
    limitMax: 0.55,
    side: 'left',
    role: 'ankle',
  },
  'rightLowerLeg>rightFoot': {
    kind: 'revolute',
    axis: 'characterRight',
    limitMin: -0.7,
    limitMax: 0.55,
    side: 'right',
    role: 'ankle',
  },
});

export function ragdollLinkTemplateKey(parentKey, childKey) {
  return `${parentKey}>${childKey}`;
}

/**
 * @param {string} parentKey
 * @param {string} childKey
 * @returns {RagdollLinkTemplate}
 */
export function lookupRagdollLinkTemplate(parentKey, childKey) {
  const hit = RAGDOLL_LINK_TEMPLATES[ragdollLinkTemplateKey(parentKey, childKey)];
  if (hit) return hit;
  const side = String(childKey || '').startsWith('left')
    ? 'left'
    : String(childKey || '').startsWith('right')
      ? 'right'
      : 'center';
  return { kind: 'spherical', role: 'ball', side };
}

/**
 * Human joint role for tests / debug (knee, elbow, ankle, spineBend, spherical).
 * @param {string} parentKey
 * @param {string} childKey
 */
export function humanRagdollJointRole(parentKey, childKey) {
  const t = lookupRagdollLinkTemplate(parentKey, childKey);
  if (t.role === 'knee' || t.role === 'elbow' || t.role === 'ankle' || t.role === 'spineBend') {
    return t.role;
  }
  return 'spherical';
}

/**
 * @param {string} partKey
 */
export function ragdollPartDensityMul(partKey) {
  const n = RAGDOLL_PART_DENSITY_MUL[partKey];
  return Number.isFinite(n) ? n : 1;
}

/**
 * Character basis from hips bind pose (right / up / forward).
 * @param {THREE.Object3D|null|undefined} hipsBone
 * @returns {{ right: THREE.Vector3, up: THREE.Vector3, forward: THREE.Vector3 }}
 */
export function buildCharacterBasis(hipsBone) {
  const right = new THREE.Vector3(1, 0, 0);
  const up = new THREE.Vector3(0, 1, 0);
  const forward = new THREE.Vector3(0, 0, -1);
  if (!hipsBone) {
    return { right, up, forward };
  }
  const q = new THREE.Quaternion();
  hipsBone.getWorldQuaternion(q);
  right.applyQuaternion(q).normalize();
  up.applyQuaternion(q).normalize();
  // Re-orthogonalize forward from right × up (character facing).
  forward.copy(right).cross(up);
  if (forward.lengthSq() < 1e-8) {
    forward.set(0, 0, -1).applyQuaternion(q).normalize();
  } else {
    forward.normalize();
  }
  // Keep up roughly vertical if hips are twisted.
  up.copy(forward).cross(right).normalize();
  return { right, up, forward };
}

/**
 * Prefer limb binormal when the chain has a bend; else recipe axis from basis.
 * @param {RagdollLinkTemplate} template
 * @param {{ right: THREE.Vector3, up: THREE.Vector3, forward: THREE.Vector3 }} basis
 * @param {THREE.Vector3|null} [limbDir]
 * @param {THREE.Vector3|null} [nextDir]
 */
export function resolveHingeAxisWorld(template, basis, limbDir = null, nextDir = null) {
  const axis = new THREE.Vector3();
  if (limbDir && nextDir && limbDir.lengthSq() > 1e-8 && nextDir.lengthSq() > 1e-8) {
    axis.copy(limbDir).normalize().cross(nextDir.clone().normalize());
    if (axis.lengthSq() > 1e-6) {
      axis.normalize();
      return ensureFlexionSign(axis, template, basis, limbDir);
    }
  }
  const recipe = template.axis || 'characterRight';
  if (recipe === 'characterForward') axis.copy(basis.forward);
  else if (recipe === 'limbBinormal') {
    if (limbDir && limbDir.lengthSq() > 1e-8) {
      axis.copy(limbDir).normalize().cross(basis.up);
      if (axis.lengthSq() < 1e-6) axis.copy(basis.right);
      else axis.normalize();
    } else {
      axis.copy(basis.right);
    }
  } else {
    axis.copy(basis.right);
  }
  return ensureFlexionSign(axis, template, basis, limbDir);
}

/**
 * Flip hinge axis so positive limit matches human flexion for meshyrig.
 * Knee: heel toward butt (flex around +right with limb down).
 * Elbow: forearm toward upper arm.
 * @param {THREE.Vector3} axis
 * @param {RagdollLinkTemplate} template
 * @param {{ right: THREE.Vector3, up: THREE.Vector3, forward: THREE.Vector3 }} basis
 * @param {THREE.Vector3|null} [limbDir]
 */
export function ensureFlexionSign(axis, template, basis, limbDir = null) {
  const out = axis.clone().normalize();
  const role = template.role || 'ball';
  if (role === 'knee' || role === 'ankle' || role === 'spineBend') {
    // Want axis · characterRight >= 0 so +angle is the authored flexion band.
    if (out.dot(basis.right) < 0) out.negate();
  } else if (role === 'elbow') {
    // Prefer axis · forward >= 0; for right side keep consistent with forward.
    if (out.dot(basis.forward) < 0) out.negate();
    if (template.side === 'right' && limbDir) {
      // Keep handedness stable if binormal flipped.
      const check = new THREE.Vector3().copy(limbDir).normalize().cross(basis.up);
      if (check.lengthSq() > 1e-6 && out.dot(check.normalize()) < 0) out.negate();
    }
  }
  return out;
}
