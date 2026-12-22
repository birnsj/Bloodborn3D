/**
 * Skeleton + scale-mark helpers for MeshyModelPreview / Characters bind-pose view.
 */

import * as THREE from 'three';
import { computeCharacterMeshBounds } from '../../runtime/play/characterMeshBounds.js';
import { PREVIEW_SCALE_MARKS } from './previewScaleMarks.js';

export function meshHasSkeleton(root) {
  if (!root) return false;
  let found = false;
  root.traverse((obj) => {
    if (found) return;
    if (obj.isSkinnedMesh && obj.skeleton?.bones?.length) found = true;
  });
  return found;
}

/**
 * SkeletonHelper only finds bones by walking *children*.
 * Meshy rigs parent SkinnedMesh as a *sibling* of Hips under Armature — passing the
 * mesh yields an empty helper. Walk up from the root bone to the Armature instead.
 * @param {THREE.SkinnedMesh} skinned
 * @returns {THREE.Object3D}
 */
export function findSkeletonHelperTarget(skinned) {
  const bones = skinned?.skeleton?.bones;
  if (!bones?.length) return skinned;
  let rootBone = bones[0];
  while (rootBone.parent?.isBone) rootBone = rootBone.parent;
  // Armature (or equivalent) that parents the bone hierarchy.
  return rootBone.parent || rootBone;
}

/**
 * One SkeletonHelper per unique skeleton under root.
 * Requires a SkeletonUtils-cloned hierarchy so bones belong to this scene graph.
 * @returns {THREE.SkeletonHelper[]}
 */
export function createSkeletonHelpers(root) {
  const helpers = [];
  if (!root) return helpers;
  const seen = new Set();
  root.traverse((obj) => {
    if (!obj.isSkinnedMesh || !obj.skeleton?.bones?.length) return;
    if (seen.has(obj.skeleton)) return;
    seen.add(obj.skeleton);
    const target = findSkeletonHelperTarget(obj);
    const helper = new THREE.SkeletonHelper(target);
    helper.name = 'bbSkeletonHelper';
    helper.frustumCulled = false;
    helper.renderOrder = 10;
    if (helper.material) {
      // Draw on top of the mesh so the rig stays readable in bind pose.
      helper.material.depthTest = false;
      helper.material.depthWrite = false;
      if (helper.material.color) helper.material.color.setHex(0xff66aa);
    }
    helpers.push(helper);
  });
  return helpers;
}

/**
 * Preview GridHelper(4, 8) uses 0.5 m cells. Put the ruler on a cell line.
 * Floor is the grid plane (y = floorY, normally 0 after grounding feet).
 */
export const PREVIEW_GRID_CELL_METERS = 0.5;
export const PREVIEW_SCALE_RULER_X = 1.0;

/**
 * Vertical ruler + horizontal marks at Metrics heights above the grid floor.
 * @param {number} [floorY=0] world Y of the grid / mesh feet
 * @returns {THREE.Group}
 */
export function createScaleMarksGroup(floorY = 0, marks = PREVIEW_SCALE_MARKS) {
  const group = new THREE.Group();
  group.name = 'bbScaleMarks';
  const markList = Array.isArray(marks) && marks.length ? marks : PREVIEW_SCALE_MARKS;

  const x = PREVIEW_SCALE_RULER_X;
  const top = Math.max(...markList.map((m) => m.meters), 3) + 0.15;
  const rulerMat = new THREE.LineBasicMaterial({ color: 0x8a93a3, transparent: true, opacity: 0.85 });
  const rulerGeo = new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(x, floorY, 0),
    new THREE.Vector3(x, floorY + top, 0),
  ]);
  group.add(new THREE.Line(rulerGeo, rulerMat));

  for (const mark of markList) {
    const y = floorY + mark.meters;
    const mat = new THREE.LineBasicMaterial({
      color: mark.color,
      transparent: true,
      opacity: 0.95,
    });
    // Span across the character toward the ruler so the line reads against the grid.
    const geo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(-PREVIEW_SCALE_RULER_X, y, 0),
      new THREE.Vector3(x, y, 0),
    ]);
    const line = new THREE.Line(geo, mat);
    line.userData.scaleMarkId = mark.id;
    line.userData.scaleMarkY = y;
    group.add(line);
  }

  return group;
}

/**
 * Grow a bounds box to include the Metrics height ruler.
 * Marks sit on the grid floor at x = ±PREVIEW_SCALE_RULER_X, up through the wall line.
 * Preview cameras do not use this to reframe when Measuring turns on.
 * @param {THREE.Box3} box
 * @param {number} [floorY=0]
 * @param {typeof PREVIEW_SCALE_MARKS} [marks]
 * @returns {THREE.Box3}
 */
export function expandBoundsForScaleMarks(box, floorY = 0, marks = PREVIEW_SCALE_MARKS) {
  if (!box) return box;
  const markList = Array.isArray(marks) && marks.length ? marks : PREVIEW_SCALE_MARKS;
  const top = Math.max(...markList.map((mark) => mark.meters), 3) + 0.15;
  const x = PREVIEW_SCALE_RULER_X;
  box.expandByPoint(new THREE.Vector3(-x, floorY, 0));
  box.expandByPoint(new THREE.Vector3(x, floorY + top, 0));
  return box;
}

/**
 * Mesh/geometry AABB in world space for preview framing.
 * Uses bind-pose geometry — not SkeletonHelper / bone tips.
 * Meshy rigged GLBs: POSITION is already meters; Armature scale ~0.01 is for cm bones.
 * Applying that scale to geometry makes framing ~100× too tight (character looks huge).
 * @param {THREE.Object3D} object
 * @returns {THREE.Box3}
 */
export function computePreviewBounds(object) {
  return computeCharacterMeshBounds(object);
}

/**
 * Center on XZ, then put AABB feet on floorY (default grid plane 0).
 * @param {THREE.Object3D} object
 * @param {number} [floorY=0]
 */
export function groundObjectToFloor(object, floorY = 0) {
  if (!object) return floorY;
  object.updateMatrixWorld(true);
  const box = computePreviewBounds(object);
  if (box.isEmpty()) return floorY;
  const center = new THREE.Vector3();
  box.getCenter(center);
  object.position.x -= center.x;
  object.position.z -= center.z;
  object.updateMatrixWorld(true);
  const grounded = computePreviewBounds(object);
  if (!grounded.isEmpty()) {
    object.position.y += floorY - grounded.min.y;
    object.updateMatrixWorld(true);
  }
  return floorY;
}

/**
 * Uniform-scale a grounded character so bind-pose AABB height matches standing stature.
 * Import / Age bake use the same stature (eyes land on the Age eye mark for human ratio).
 * @param {THREE.Object3D} object
 * @param {number} targetHeightMeters
 * @returns {number} scale factor applied (1 = unchanged)
 */
export function scaleObjectToStandingHeight(object, targetHeightMeters) {
  const target = Number(targetHeightMeters);
  if (!object || !(target > 0.1)) return 1;
  object.updateMatrixWorld(true);
  const box = computePreviewBounds(object);
  if (box.isEmpty()) return 1;
  const height = box.max.y - box.min.y;
  if (!(height > 1e-6)) return 1;
  const factor = target / height;
  if (!(factor > 0) || Math.abs(factor - 1) < 1e-4) return 1;
  object.scale.multiplyScalar(factor);
  object.updateMatrixWorld(true);
  return factor;
}

export function disposeOverlayObject(obj) {
  if (!obj) return;
  obj.traverse((child) => {
    if (child.geometry) child.geometry.dispose?.();
    if (child.material) {
      if (Array.isArray(child.material)) child.material.forEach((m) => m.dispose?.());
      else child.material.dispose?.();
    }
  });
}

/**
 * Snapshot bone local TRS for preview reset.
 * Prefer this over skeleton.pose() on Meshy rigs: pose() decomposes IBMs and can bake
 * Armature scale (~0.01) into every bone, collapsing the skinned mesh to a speck.
 * @param {THREE.Object3D} root
 * @returns {{ bone: THREE.Bone, position: THREE.Vector3, quaternion: THREE.Quaternion, scale: THREE.Vector3 }[]}
 */
export function captureBoneBindLocals(root) {
  const out = [];
  if (!root) return out;
  root.traverse((obj) => {
    if (!obj.isBone) return;
    out.push({
      bone: obj,
      position: obj.position.clone(),
      quaternion: obj.quaternion.clone(),
      scale: obj.scale.clone(),
    });
  });
  return out;
}

/**
 * Restore locals from captureBoneBindLocals and refresh skinned skeletons.
 * @param {THREE.Object3D} root
 * @param {{ bone: THREE.Bone, position: THREE.Vector3, quaternion: THREE.Quaternion, scale: THREE.Vector3 }[]} locals
 */
export function restoreBoneBindLocals(root, locals) {
  if (!root || !locals?.length) return;
  for (const local of locals) {
    if (!local?.bone) continue;
    local.bone.position.copy(local.position);
    local.bone.quaternion.copy(local.quaternion);
    local.bone.scale.copy(local.scale);
  }
  root.traverse((obj) => {
    if (obj.isSkinnedMesh && obj.skeleton) obj.skeleton.update();
  });
  root.updateMatrixWorld(true);
}
