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
 *   role?: 'knee'|'elbow'|'ankle'|'spineBend'|'hip'|'shoulder'|'wrist'|'ball',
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
  leftShoulder: 0.9,
  rightShoulder: 0.9,
  leftUpperArm: 0.95,
  rightUpperArm: 0.95,
  leftLowerArm: 0.8,
  rightLowerArm: 0.8,
  leftHand: 0.55,
  rightHand: 0.55,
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
/**
 * Human limp template: Rapier JS only exposes angle limits on revolute joints
 * (not spherical), so hips/shoulders are 1-DOF hinges with anatomic ranges
 * instead of free ball sockets that spin limbs through the torso.
 */
export const RAGDOLL_LINK_TEMPLATES = Object.freeze({
  // Spine column: nearly rigid (segments stack; wide per-joint bands still fold).
  'hips>spine': {
    kind: 'revolute',
    axis: 'characterRight',
    limitMin: -0.04,
    limitMax: 0.08,
    side: 'center',
    role: 'spineBend',
  },
  'spine>spine1': {
    kind: 'revolute',
    axis: 'characterRight',
    limitMin: -0.04,
    limitMax: 0.08,
    side: 'center',
    role: 'spineBend',
  },
  'spine1>spine2': {
    kind: 'revolute',
    axis: 'characterRight',
    limitMin: -0.04,
    limitMax: 0.08,
    side: 'center',
    role: 'spineBend',
  },
  'spine>spine2': {
    kind: 'revolute',
    axis: 'characterRight',
    limitMin: -0.04,
    limitMax: 0.08,
    side: 'center',
    role: 'spineBend',
  },
  // Neck keeps a little more nod than the thoracic stack.
  'spine2>neck': {
    kind: 'revolute',
    axis: 'characterRight',
    limitMin: -0.25,
    limitMax: 0.35,
    side: 'center',
    role: 'spineBend',
  },
  'neck>head': {
    kind: 'revolute',
    axis: 'characterRight',
    limitMin: -0.3,
    limitMax: 0.35,
    side: 'center',
    role: 'spineBend',
  },
  'spine2>head': {
    kind: 'revolute',
    axis: 'characterRight',
    limitMin: -0.25,
    limitMax: 0.35,
    side: 'center',
    role: 'spineBend',
  },
  'spine>neck': {
    kind: 'revolute',
    axis: 'characterRight',
    limitMin: -0.25,
    limitMax: 0.35,
    side: 'center',
    role: 'spineBend',
  },
  // Shoulder: static bands are the editor fallback. Runtime pose-aware limits
  // drop toward a hang and cap extra raise so T-pose / mid-swing deaths do not
  // lift the arms and cross the hands; authored jointOverrides stay spawn-relative.
  'spine2>leftShoulder': {
    kind: 'revolute',
    axis: 'characterForward',
    limitMin: -0.08,
    limitMax: 0.95,
    side: 'left',
    role: 'shoulder',
  },
  'spine2>rightShoulder': {
    kind: 'revolute',
    axis: 'characterForward',
    limitMin: -0.08,
    limitMax: 0.95,
    side: 'right',
    role: 'shoulder',
  },
  'spine2>leftUpperArm': {
    kind: 'revolute',
    axis: 'characterForward',
    limitMin: -0.08,
    limitMax: 0.95,
    side: 'left',
    role: 'shoulder',
  },
  'spine2>rightUpperArm': {
    kind: 'revolute',
    axis: 'characterForward',
    limitMin: -0.08,
    limitMax: 0.95,
    side: 'right',
    role: 'shoulder',
  },
  'leftShoulder>leftUpperArm': {
    kind: 'revolute',
    axis: 'characterForward',
    limitMin: -0.06,
    limitMax: 0.85,
    side: 'left',
    role: 'shoulder',
  },
  'rightShoulder>rightUpperArm': {
    kind: 'revolute',
    axis: 'characterForward',
    limitMin: -0.06,
    limitMax: 0.85,
    side: 'right',
    role: 'shoulder',
  },
  // Elbow: flexion only. Cap near 90° so forearms do not curl hands to the head.
  'leftUpperArm>leftLowerArm': {
    kind: 'revolute',
    axis: 'characterForward',
    limitMin: -0.05,
    limitMax: 1.28,
    side: 'left',
    role: 'elbow',
  },
  'rightUpperArm>rightLowerArm': {
    kind: 'revolute',
    axis: 'characterForward',
    limitMin: -0.05,
    limitMax: 1.28,
    side: 'right',
    role: 'elbow',
  },
  'leftLowerArm>leftHand': {
    kind: 'revolute',
    axis: 'characterForward',
    limitMin: -0.5,
    limitMax: 0.7,
    side: 'left',
    role: 'wrist',
  },
  'rightLowerArm>rightHand': {
    kind: 'revolute',
    axis: 'characterForward',
    limitMin: -0.5,
    limitMax: 0.7,
    side: 'right',
    role: 'wrist',
  },
  // Hip: sagittal flexion (thigh forward / slight trail back). Cap near 65° so
  // a limp falls over instead of folding the thighs into the chest.
  'hips>leftUpperLeg': {
    kind: 'revolute',
    axis: 'characterRight',
    limitMin: -0.35,
    limitMax: 1.15,
    side: 'left',
    role: 'hip',
  },
  'hips>rightUpperLeg': {
    kind: 'revolute',
    axis: 'characterRight',
    limitMin: -0.35,
    limitMax: 1.15,
    side: 'right',
    role: 'hip',
  },
  // Knee: heel toward butt only. Cap near 70° so both legs buckle without
  // folding the feet up to the hips.
  'leftUpperLeg>leftLowerLeg': {
    kind: 'revolute',
    axis: 'characterRight',
    limitMin: -0.05,
    limitMax: 1.2,
    side: 'left',
    role: 'knee',
  },
  'rightUpperLeg>rightLowerLeg': {
    kind: 'revolute',
    axis: 'characterRight',
    limitMin: -0.05,
    limitMax: 1.2,
    side: 'right',
    role: 'knee',
  },
  'leftLowerLeg>leftFoot': {
    kind: 'revolute',
    axis: 'characterRight',
    limitMin: -0.6,
    limitMax: 0.45,
    side: 'left',
    role: 'ankle',
  },
  'rightLowerLeg>rightFoot': {
    kind: 'revolute',
    axis: 'characterRight',
    limitMin: -0.6,
    limitMax: 0.45,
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
  return {
    kind: 'revolute',
    axis: 'characterRight',
    limitMin: -0.2,
    limitMax: 1.5,
    role: 'spineBend',
    side,
  };
}

/**
 * Template plus optional character `jointOverrides` (`parent>child` → radians).
 * @param {string} parentKey
 * @param {string} childKey
 * @param {{ jointOverrides?: Record<string, { limitMin?: number, limitMax?: number }> }|null|undefined} [settings]
 */
export function resolveRagdollLinkTemplate(parentKey, childKey, settings = null) {
  const base = lookupRagdollLinkTemplate(parentKey, childKey);
  const key = ragdollLinkTemplateKey(parentKey, childKey);
  const over = settings?.jointOverrides?.[key];
  if (!over || typeof over !== 'object') return base;
  let lo = Number(over.limitMin);
  let hi = Number(over.limitMax);
  if (!Number.isFinite(lo)) lo = base.limitMin;
  if (!Number.isFinite(hi)) hi = base.limitMax;
  if (lo > hi) {
    const t = lo;
    lo = hi;
    hi = t;
  }
  return {
    ...base,
    limitMin: lo,
    limitMax: hi,
  };
}

/**
 * Human joint role for tests / debug (knee, elbow, ankle, spineBend, spherical).
 * @param {string} parentKey
 * @param {string} childKey
 */
export function humanRagdollJointRole(parentKey, childKey) {
  const t = lookupRagdollLinkTemplate(parentKey, childKey);
  if (
    t.role === 'knee'
    || t.role === 'elbow'
    || t.role === 'ankle'
    || t.role === 'spineBend'
    || t.role === 'hip'
    || t.role === 'shoulder'
    || t.role === 'wrist'
  ) {
    return t.role;
  }
  return t.kind === 'revolute' ? 'spineBend' : 'spherical';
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
 * Human hinges use the template recipe axis from the hips basis.
 * A standing hip's tiny lateral offset made the limb binormal point along
 * character forward, and left/right crossed the opposite way — one knee
 * folded shut while the other stayed locked.
 * @param {RagdollLinkTemplate} template
 * @param {{ right: THREE.Vector3, up: THREE.Vector3, forward: THREE.Vector3 }} basis
 * @param {THREE.Vector3|null} [limbDir]
 * @param {THREE.Vector3|null} [nextDir]
 */
export function resolveHingeAxisWorld(template, basis, limbDir = null, nextDir = null) {
  const axis = new THREE.Vector3();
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
  void nextDir;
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
  if (role === 'knee' || role === 'ankle' || role === 'spineBend' || role === 'hip') {
    // Want axis · characterRight >= 0 so +angle is the authored flexion band.
    // A near-zero dot means the axis is not the sagittal hinge at all.
    if (Math.abs(out.dot(basis.right)) < 0.35) out.copy(basis.right);
    else if (out.dot(basis.right) < 0) out.negate();
    // Knees fold the shin backward; hips fold the thigh forward.
    if (role === 'hip') out.negate();
  } else if (role === 'elbow' || role === 'shoulder' || role === 'wrist') {
    // Prefer axis · forward >= 0; for right side keep consistent with forward.
    if (Math.abs(out.dot(basis.forward)) < 0.35) out.copy(basis.forward);
    else if (out.dot(basis.forward) < 0) out.negate();
    if (template.side === 'right' && limbDir) {
      // Keep handedness stable if binormal flipped.
      const check = new THREE.Vector3().copy(limbDir).normalize().cross(basis.up);
      if (check.lengthSq() > 1e-6 && out.dot(check.normalize()) < 0) out.negate();
    }
  }
  return out;
}

/** Arm elevation at hang, radians below the outward horizontal. */
export const RAGDOLL_SHOULDER_HANG_ELEV = -1.18;
/** Extra raise allowed from the current pose, unless the arm is already higher. */
export const RAGDOLL_SHOULDER_RAISE_ELEV = 0.12;
/** Spawn-relative raise slack so a hanging arm can swing without going overhead. */
export const RAGDOLL_SHOULDER_RAISE_SLACK = 0.16;

/**
 * Elevation of an arm direction: 0 = out to the side, + = raised, − = dropped.
 * @param {THREE.Vector3} armDir
 * @param {{ right: THREE.Vector3, up: THREE.Vector3 }} basis
 * @param {'left'|'right'|string|null|undefined} side
 */
export function armElevationFromDir(armDir, basis, side) {
  if (!armDir || armDir.lengthSq() < 1e-10 || !basis?.up || !basis?.right) return 0;
  const dir = armDir.clone().normalize();
  const outward = side === 'right' ? -1 : 1;
  return Math.atan2(dir.dot(basis.up), dir.dot(basis.right) * outward);
}

/**
 * Spawn-relative shoulder limits from the current arm elevation.
 * Serial clavicle + upper-arm hinges split the drop so they can reach a hang
 * without each swinging a full extra arc across the body. Raise stays a modest
 * slack unless the arm already starts above the raise cap.
 * @param {RagdollLinkTemplate} template
 * @param {number} elevation
 * @param {number} [hingeCount]
 * @param {string} [childKey]
 * @returns {{ limitMin: number, limitMax: number }}
 */
export function poseAwareShoulderLimits(template, elevation, hingeCount = 1, childKey = '') {
  const baseMin = Number.isFinite(template?.limitMin) ? template.limitMin : -0.08;
  const baseMax = Number.isFinite(template?.limitMax) ? template.limitMax : 0.95;
  if (template?.role !== 'shoulder' || !Number.isFinite(elevation)) {
    return { limitMin: baseMin, limitMax: baseMax };
  }
  const serial = Math.max(1, Math.round(Number(hingeCount) || 1)) > 1;
  const clavicle = String(childKey || '').endsWith('Shoulder');
  const share = !serial ? 1 : clavicle ? 0.55 : 1;
  const drop = Math.max(0, elevation - RAGDOLL_SHOULDER_HANG_ELEV) * share;
  const raiseCap = Math.max(elevation, RAGDOLL_SHOULDER_RAISE_ELEV);
  const raiseRoom = Math.max(0.08, raiseCap - elevation);
  const limitMin = drop > 0.02 ? -drop : baseMin;
  const limitMax = Math.max(0.08, Math.min(RAGDOLL_SHOULDER_RAISE_SLACK, raiseRoom, baseMax));
  if (limitMin > limitMax) {
    return { limitMin: baseMin, limitMax: Math.max(baseMin + 0.08, limitMax) };
  }
  return { limitMin, limitMax };
}

/**
 * Authored shoulder overrides stay spawn-relative. Otherwise use the live pose.
 * @param {string} parentKey
 * @param {string} childKey
 * @param {{ jointOverrides?: Record<string, { limitMin?: number, limitMax?: number }> }|null|undefined} settings
 * @param {{ elevationBySide?: Record<string, number>, hingeCountBySide?: Record<string, number> }|null|undefined} pose
 */
export function resolveRuntimeRagdollLinkTemplate(parentKey, childKey, settings = null, pose = null) {
  const template = resolveRagdollLinkTemplate(parentKey, childKey, settings);
  const key = ragdollLinkTemplateKey(parentKey, childKey);
  const over = settings?.jointOverrides?.[key];
  if (over && typeof over === 'object') return template;
  if (template.role !== 'shoulder' || !pose) return template;
  const side = template.side === 'right' ? 'right' : 'left';
  const elev = Number(pose.elevationBySide?.[side]);
  const n = Number(pose.hingeCountBySide?.[side]) || 1;
  const aware = poseAwareShoulderLimits(
    template,
    Number.isFinite(elev) ? elev : 0,
    n,
    childKey,
  );
  return {
    ...template,
    limitMin: aware.limitMin,
    limitMax: aware.limitMax,
  };
}
