/**
 * Overlap detection + helper recolor for ragdoll collision wireframes.
 * Kept out of previewRagdoll.js (file-size budget).
 */

import * as THREE from 'three';
import { findCapsuleOverlaps } from '../../geometry/capsuleIntersection.js';
import {
  RAGDOLL_GROUP_LIMB_L,
  RAGDOLL_GROUP_LIMB_R,
  RAGDOLL_GROUP_TORSO,
  ragdollPartCollisionMembership,
} from './previewRagdoll.js';
import { RAGDOLL_LINK_TEMPLATES } from './ragdollHumanTemplate.js';

const OVERLAP_COLOR = 0xff4a4a;
const _scale = new THREE.Vector3();
const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _mat = new THREE.Matrix4();

/** Linked parent→child pairs (contacts already off). */
const LINKED_PAIRS = (() => {
  const set = new Set();
  for (const key of Object.keys(RAGDOLL_LINK_TEMPLATES)) {
    const [parent, child] = key.split('>');
    if (!parent || !child) continue;
    set.add(`${parent}|${child}`);
    set.add(`${child}|${parent}`);
  }
  return set;
})();

/**
 * Skip pairs physics also ignores: jointed links + same-side / torso–torso stacks.
 * @param {string} keyA
 * @param {string} keyB
 */
export function shouldSkipRagdollOverlapPair(keyA, keyB) {
  const a = String(keyA || '');
  const b = String(keyB || '');
  if (!a || !b || a === b) return true;
  if (LINKED_PAIRS.has(`${a}|${b}`)) return true;
  const ma = ragdollPartCollisionMembership(a);
  const mb = ragdollPartCollisionMembership(b);
  if (ma === mb) return true;
  // Same-side stacks already covered by membership; keep torso↔torso off.
  if (ma === RAGDOLL_GROUP_TORSO && mb === RAGDOLL_GROUP_TORSO) return true;
  if (ma === RAGDOLL_GROUP_LIMB_L && mb === RAGDOLL_GROUP_LIMB_L) return true;
  if (ma === RAGDOLL_GROUP_LIMB_R && mb === RAGDOLL_GROUP_LIMB_R) return true;
  return false;
}

/**
 * World-space capsules/balls from a collision helper group.
 * @param {THREE.Object3D|null} helpers
 * @returns {Array<object>}
 */
export function listCollisionHelperWorldCapsules(helpers) {
  const out = [];
  if (!helpers) return out;
  helpers.updateMatrixWorld(true);
  helpers.traverse((obj) => {
    if (!obj.isMesh) return;
    const key = obj.userData?.ragdollPartKey;
    if (!key) return;
    const geo = obj.geometry;
    if (!geo) return;
    obj.matrixWorld.decompose(_a, new THREE.Quaternion(), _scale);
    const sx = Math.max(1e-6, Math.abs(_scale.x));
    const isSphere = geo.type === 'SphereGeometry'
      || (geo.parameters?.radius != null && geo.parameters?.length == null);
    if (isSphere) {
      const r = (geo.parameters?.radius ?? 0.04) * sx;
      const center = new THREE.Vector3();
      obj.getWorldPosition(center);
      out.push({ key, kind: 'ball', center, radius: r });
      return;
    }
    if (geo.type === 'CapsuleGeometry' || geo.parameters?.length != null) {
      const radius = (geo.parameters.radius ?? 0.02) * sx;
      const length = (geo.parameters.length ?? 0.02) * Math.max(1e-6, Math.abs(_scale.y));
      _a.set(0, -length * 0.5, 0);
      _b.set(0, length * 0.5, 0);
      _mat.copy(obj.matrixWorld);
      _a.applyMatrix4(_mat);
      _b.applyMatrix4(_mat);
      out.push({
        key,
        kind: 'capsule',
        a: { x: _a.x, y: _a.y, z: _a.z },
        b: { x: _b.x, y: _b.y, z: _b.z },
        radius,
      });
    }
  });
  return out;
}

/**
 * @param {THREE.Object3D|null} helpers
 * @returns {{ count: number, pairs: Array<{ a: string, b: string }>, keys: Set<string> }}
 */
export function findRagdollHelperOverlaps(helpers) {
  const shapes = listCollisionHelperWorldCapsules(helpers);
  return findCapsuleOverlaps(shapes, shouldSkipRagdollOverlapPair);
}

/**
 * Tint intersecting part meshes; restore others to their base helper color.
 * @param {THREE.Object3D|null} helpers
 * @param {Set<string>|Iterable<string>|null} overlapKeys
 */
export function applyRagdollHelperOverlapHighlight(helpers, overlapKeys) {
  if (!helpers) return;
  const hot = overlapKeys instanceof Set
    ? overlapKeys
    : new Set(overlapKeys || []);
  helpers.traverse((obj) => {
    if (!obj.isMesh || !obj.userData?.ragdollPartKey) return;
    let mat = obj.material;
    if (!mat || !mat.color) return;
    // Helper group shares L/R/torso mats — clone per mesh so highlights are independent.
    if (!mat.userData?.ragdollUniqueMat) {
      const base = mat.color.getHex();
      mat = mat.clone();
      mat.userData = { ...(obj.material.userData || {}), baseHelperColor: base, ragdollUniqueMat: true };
      obj.material = mat;
    } else if (mat.userData.baseHelperColor == null) {
      mat.userData.baseHelperColor = mat.color.getHex();
    }
    const key = obj.userData.ragdollPartKey;
    const next = hot.has(key) ? OVERLAP_COLOR : mat.userData.baseHelperColor;
    if (mat.color.getHex() !== next) mat.color.setHex(next);
  });
}

/**
 * Detect overlaps on a helper group and apply highlight. Returns overlap summary.
 * @param {THREE.Object3D|null} helpers
 */
export function updateRagdollHelperOverlapHighlight(helpers) {
  const result = findRagdollHelperOverlaps(helpers);
  applyRagdollHelperOverlapHighlight(helpers, result.keys);
  return result;
}
