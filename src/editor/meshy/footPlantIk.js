/**
 * Editor-preview IK (feet / hands / look-at) via CCD.
 * Does not mutate skeleton.bones (that breaks boneTexture / skinning).
 * Targets are plain Object3Ds; only existing bones rotate after mixer.update.
 */
import * as THREE from 'three';
import { MIXAMO_CLIP_BONE_CANDIDATES } from './adaptClipToSkeleton.js';
import { findSkeletonHelperTarget } from './modelPreviewOverlays.js';

const _targetPos = new THREE.Vector3();
const _effectorPos = new THREE.Vector3();
const _linkPos = new THREE.Vector3();
const _invLinkQ = new THREE.Quaternion();
const _linkScale = new THREE.Vector3();
const _effectorVec = new THREE.Vector3();
const _targetVec = new THREE.Vector3();
const _axis = new THREE.Vector3();
const _quaternion = new THREE.Quaternion();
const _world = new THREE.Vector3();
const _local = new THREE.Vector3();
const _hipsWorld = new THREE.Vector3();
const _fwd = new THREE.Vector3();
const _sideOffset = new THREE.Vector3();
const _savedQuats = [];
const _ikQuats = [];

const DEFAULT_ITERATIONS = 10;
const HAND_REACH_FORWARD_M = 0.45;
const HAND_REACH_HEIGHT_M = 1.05;

/**
 * Prefer the skinned mesh with the richest skeleton under root.
 * @param {THREE.Object3D|null} root
 * @returns {THREE.SkinnedMesh|null}
 */
export function findPrimarySkinnedMesh(root) {
  let best = null;
  root?.traverse((obj) => {
    if (!obj?.isSkinnedMesh || !obj.skeleton?.bones?.length) return;
    if (!best || obj.skeleton.bones.length > best.skeleton.bones.length) {
      best = obj;
    }
  });
  return best;
}

/**
 * @param {THREE.Bone[]} bones
 * @param {readonly string[]} candidates
 * @returns {number} bone index or -1
 */
export function resolveBoneIndexByCandidates(bones, candidates) {
  if (!Array.isArray(bones) || !bones.length || !candidates?.length) return -1;
  const byName = new Map();
  for (let i = 0; i < bones.length; i += 1) {
    const name = bones[i]?.name;
    if (name && !byName.has(name)) byName.set(name, i);
  }
  for (const name of candidates) {
    if (byName.has(name)) return byName.get(name);
  }
  const lower = new Map();
  for (const [name, index] of byName) {
    lower.set(name.toLowerCase(), index);
  }
  for (const name of candidates) {
    const hit = lower.get(String(name).toLowerCase());
    if (hit != null) return hit;
  }
  return -1;
}

function resolveParentChain(bones, keys) {
  const indices = keys.map((key) => (
    resolveBoneIndexByCandidates(bones, MIXAMO_CLIP_BONE_CANDIDATES[key] || [])
  ));
  if (indices.some((i) => i < 0)) return null;
  for (let i = 0; i < indices.length - 1; i += 1) {
    if (bones[indices[i]].parent !== bones[indices[i + 1]]) return null;
  }
  return indices;
}

/**
 * Resolve left/right UpLeg → Leg → Foot indices when the parenting chain is valid.
 * @param {THREE.SkinnedMesh|null} skinnedMesh
 */
export function resolveLegIkChains(skinnedMesh) {
  const empty = { left: null, right: null };
  const bones = skinnedMesh?.skeleton?.bones;
  if (!Array.isArray(bones) || !bones.length) return empty;

  const side = (upKey, legKey, footKey) => {
    const indices = resolveParentChain(bones, [footKey, legKey, upKey]);
    if (!indices) return null;
    return { foot: indices[0], leg: indices[1], upLeg: indices[2] };
  };

  return {
    left: side('LeftUpLeg', 'LeftLeg', 'LeftFoot'),
    right: side('RightUpLeg', 'RightLeg', 'RightFoot'),
  };
}

/**
 * Arm → ForeArm → Hand chains.
 * @param {THREE.SkinnedMesh|null} skinnedMesh
 */
export function resolveArmIkChains(skinnedMesh) {
  const empty = { left: null, right: null };
  const bones = skinnedMesh?.skeleton?.bones;
  if (!Array.isArray(bones) || !bones.length) return empty;

  const side = (armKey, foreKey, handKey) => {
    const indices = resolveParentChain(bones, [handKey, foreKey, armKey]);
    if (!indices) return null;
    return { hand: indices[0], foreArm: indices[1], arm: indices[2] };
  };

  return {
    left: side('LeftArm', 'LeftForeArm', 'LeftHand'),
    right: side('RightArm', 'RightForeArm', 'RightHand'),
  };
}

/**
 * Head effector with Neck (and optional Spine tip) as links.
 * @param {THREE.SkinnedMesh|null} skinnedMesh
 */
export function resolveLookAtChain(skinnedMesh) {
  const bones = skinnedMesh?.skeleton?.bones;
  if (!Array.isArray(bones) || !bones.length) return null;
  const head = resolveBoneIndexByCandidates(bones, MIXAMO_CLIP_BONE_CANDIDATES.Head || []);
  if (head < 0) return null;
  const neck = resolveBoneIndexByCandidates(
    bones,
    MIXAMO_CLIP_BONE_CANDIDATES.Neck || MIXAMO_CLIP_BONE_CANDIDATES.neck || [],
  );
  const links = [];
  if (neck >= 0 && bones[head].parent === bones[neck]) {
    links.push(neck);
  } else if (bones[head].parent?.isBone) {
    const parentIdx = bones.indexOf(bones[head].parent);
    if (parentIdx >= 0) links.push(parentIdx);
  }
  if (!links.length) return null;
  return { head, links };
}

/**
 * One CCD step chain: links[0] is parent of effector, then toward root.
 * @param {THREE.Bone} effector
 * @param {THREE.Object3D|THREE.Vector3} target
 * @param {THREE.Bone[]} links
 * @param {number} iterations
 * @param {number} [blend=1] 0 = keep animated pose, 1 = full IK
 */
export function solveCcdChain(effector, target, links, iterations = DEFAULT_ITERATIONS, blend = 1) {
  if (!effector || !target || !links?.length) return;
  const amount = Math.max(0, Math.min(1, Number(blend)));
  if (amount <= 1e-6) return;

  if (target.isVector3) _targetPos.copy(target);
  else _targetPos.setFromMatrixPosition(target.matrixWorld);

  while (_savedQuats.length < links.length) {
    _savedQuats.push(new THREE.Quaternion());
  }
  for (let j = 0; j < links.length; j += 1) {
    _savedQuats[j].copy(links[j].quaternion);
  }

  const iters = Math.max(1, Math.floor(iterations) || DEFAULT_ITERATIONS);
  for (let i = 0; i < iters; i += 1) {
    for (let j = 0; j < links.length; j += 1) {
      const link = links[j];
      if (!link) continue;

      link.matrixWorld.decompose(_linkPos, _invLinkQ, _linkScale);
      _invLinkQ.invert();
      _effectorPos.setFromMatrixPosition(effector.matrixWorld);

      _effectorVec.subVectors(_effectorPos, _linkPos).applyQuaternion(_invLinkQ).normalize();
      _targetVec.subVectors(_targetPos, _linkPos).applyQuaternion(_invLinkQ).normalize();

      let angle = _targetVec.dot(_effectorVec);
      angle = Math.max(-1, Math.min(1, angle));
      angle = Math.acos(angle);
      if (angle < 1e-5) continue;

      _axis.crossVectors(_effectorVec, _targetVec).normalize();
      _quaternion.setFromAxisAngle(_axis, angle);
      link.quaternion.multiply(_quaternion);
      link.updateMatrixWorld(true);
    }
  }

  if (amount < 1 - 1e-6) {
    while (_ikQuats.length < links.length) {
      _ikQuats.push(new THREE.Quaternion());
    }
    for (let j = 0; j < links.length; j += 1) {
      _ikQuats[j].copy(links[j].quaternion);
      links[j].quaternion.copy(_savedQuats[j]).slerp(_ikQuats[j], amount);
      links[j].updateMatrixWorld(true);
    }
  }
}

function setTargetWorldPos(target, worldPos) {
  const parent = target.parent;
  if (parent) {
    parent.updateWorldMatrix(true, false);
    parent.worldToLocal(_local.copy(worldPos));
    target.position.copy(_local);
  } else {
    target.position.copy(worldPos);
  }
  target.updateMatrixWorld(true);
}

/**
 * Preview IK controller: feet plant, hand reach, head look-at.
 * @param {THREE.SkinnedMesh} skinnedMesh
 * @param {{ getCamera?: () => THREE.Camera|null }} [opts]
 * @returns {{ update: (opts: object) => void, dispose: () => void }|null}
 */
export function createFootPlantIk(skinnedMesh, { getCamera = null } = {}) {
  if (!skinnedMesh?.skeleton?.bones?.length) return null;
  const legChains = resolveLegIkChains(skinnedMesh);
  const armChains = resolveArmIkChains(skinnedMesh);
  const lookChain = resolveLookAtChain(skinnedMesh);
  if (!legChains.left && !legChains.right && !armChains.left && !armChains.right && !lookChain) {
    return null;
  }

  const bones = skinnedMesh.skeleton.bones;
  const armature = findSkeletonHelperTarget(skinnedMesh);
  /** @type {THREE.Object3D[]} */
  const owned = [];

  const makeTarget = (name) => {
    const t = new THREE.Object3D();
    t.name = name;
    armature.add(t);
    owned.push(t);
    return t;
  };

  /** @type {{ id: string, target: THREE.Object3D, effector: THREE.Bone, links: THREE.Bone[] }[]} */
  const feet = [];
  if (legChains.left) {
    feet.push({
      id: 'left',
      target: makeTarget('bbLeftFootIkTarget'),
      effector: bones[legChains.left.foot],
      links: [bones[legChains.left.leg], bones[legChains.left.upLeg]],
    });
  }
  if (legChains.right) {
    feet.push({
      id: 'right',
      target: makeTarget('bbRightFootIkTarget'),
      effector: bones[legChains.right.foot],
      links: [bones[legChains.right.leg], bones[legChains.right.upLeg]],
    });
  }

  /** @type {{ id: string, target: THREE.Object3D, effector: THREE.Bone, links: THREE.Bone[] }[]} */
  const hands = [];
  if (armChains.left) {
    hands.push({
      id: 'left',
      target: makeTarget('bbLeftHandIkTarget'),
      effector: bones[armChains.left.hand],
      links: [bones[armChains.left.foreArm], bones[armChains.left.arm]],
    });
  }
  if (armChains.right) {
    hands.push({
      id: 'right',
      target: makeTarget('bbRightHandIkTarget'),
      effector: bones[armChains.right.hand],
      links: [bones[armChains.right.foreArm], bones[armChains.right.arm]],
    });
  }

  const lookTarget = lookChain ? makeTarget('bbLookAtIkTarget') : null;
  const hipsIdx = resolveBoneIndexByCandidates(bones, MIXAMO_CLIP_BONE_CANDIDATES.Hips || []);

  return {
    update(opts = {}) {
      const plantFeet = opts.plantFeet === true;
      const plantLeft = opts.plantLeft !== false;
      const plantRight = opts.plantRight !== false;
      const plantHands = opts.plantHands === true;
      const plantHandLeft = opts.plantHandLeft !== false;
      const plantHandRight = opts.plantHandRight !== false;
      const lookAt = opts.lookAt === true;
      const feetBlend = Math.max(0, Math.min(1, Number(
        opts.plantFeetBlend ?? opts.plantBlend ?? 1,
      )));
      const handsBlend = Math.max(0, Math.min(1, Number(
        opts.plantHandsBlend ?? opts.plantBlend ?? 1,
      )));
      const lookBlend = Math.max(0, Math.min(1, Number(
        opts.lookAtBlend ?? opts.plantBlend ?? 1,
      )));
      const floorY = Number.isFinite(Number(opts.plantFloorOffset))
        ? Number(opts.plantFloorOffset)
        : 0;
      const iterations = Number(opts.iterations) || DEFAULT_ITERATIONS;

      skinnedMesh.updateMatrixWorld(true);

      if (plantFeet && feetBlend > 1e-6) {
        for (const side of feet) {
          if (side.id === 'left' && !plantLeft) continue;
          if (side.id === 'right' && !plantRight) continue;
          side.effector.getWorldPosition(_world);
          _world.y = floorY;
          setTargetWorldPos(side.target, _world);
          solveCcdChain(side.effector, side.target, side.links, iterations, feetBlend);
        }
      }

      if (plantHands && handsBlend > 1e-6) {
        if (hipsIdx >= 0) bones[hipsIdx].getWorldPosition(_hipsWorld);
        else _hipsWorld.set(0, 0, 0);
        // Character forward in preview is typically −Z after facing.
        _fwd.set(0, 0, -1);
        if (hipsIdx >= 0) {
          bones[hipsIdx].getWorldDirection(_fwd);
          _fwd.y = 0;
          if (_fwd.lengthSq() < 1e-6) _fwd.set(0, 0, -1);
          else _fwd.normalize();
        }
        for (const side of hands) {
          if (side.id === 'left' && !plantHandLeft) continue;
          if (side.id === 'right' && !plantHandRight) continue;
          const sideSign = side.id === 'left' ? -1 : 1;
          // Lateral offset in world X relative to hips (preview characters face −Z).
          _sideOffset.set(sideSign * 0.2, 0, 0);
          _world.copy(_hipsWorld)
            .addScaledVector(_fwd, HAND_REACH_FORWARD_M)
            .add(_sideOffset);
          // Chest-height reach relative to hips, never below the floor plane.
          _world.y = Math.max(floorY + 0.3, _hipsWorld.y + (HAND_REACH_HEIGHT_M - 0.9));
          setTargetWorldPos(side.target, _world);
          solveCcdChain(side.effector, side.target, side.links, iterations, handsBlend);
        }
      }

      if (lookAt && lookChain && lookTarget && lookBlend > 1e-6) {
        const cam = typeof getCamera === 'function' ? getCamera() : null;
        if (cam) {
          cam.getWorldPosition(_world);
          setTargetWorldPos(lookTarget, _world);
          const links = lookChain.links.map((i) => bones[i]).filter(Boolean);
          solveCcdChain(bones[lookChain.head], lookTarget, links, iterations, lookBlend);
        }
      }
    },
    dispose() {
      for (const obj of owned) {
        obj.parent?.remove(obj);
      }
      owned.length = 0;
      feet.length = 0;
      hands.length = 0;
    },
  };
}

/** @deprecated alias — same as createFootPlantIk */
export const createPreviewIk = createFootPlantIk;
