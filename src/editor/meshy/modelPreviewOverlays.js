/**
 * Skeleton + scale-mark helpers for MeshyModelPreview / Characters bind-pose view.
 */

import * as THREE from 'three';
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
 * One SkeletonHelper per unique skeleton under root.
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
    const helper = new THREE.SkeletonHelper(obj);
    helper.name = 'bbSkeletonHelper';
    helper.frustumCulled = false;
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
export function createScaleMarksGroup(floorY = 0) {
  const group = new THREE.Group();
  group.name = 'bbScaleMarks';

  const x = PREVIEW_SCALE_RULER_X;
  const top = Math.max(...PREVIEW_SCALE_MARKS.map((m) => m.meters), 3) + 0.15;
  const rulerMat = new THREE.LineBasicMaterial({ color: 0x8a93a3, transparent: true, opacity: 0.85 });
  const rulerGeo = new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(x, floorY, 0),
    new THREE.Vector3(x, floorY + top, 0),
  ]);
  group.add(new THREE.Line(rulerGeo, rulerMat));

  for (const mark of PREVIEW_SCALE_MARKS) {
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
 * Mesh/geometry AABB in world space for preview framing.
 * Uses bind-pose geometry — not SkeletonHelper / bone tips.
 * Meshy rigged GLBs: POSITION is already meters; Armature scale ~0.01 is for cm bones.
 * Applying that scale to geometry makes framing ~100× too tight (character looks huge).
 * @param {THREE.Object3D} object
 * @returns {THREE.Box3}
 */
export function computePreviewBounds(object) {
  const box = new THREE.Box3();
  if (!object) return box;
  object.updateMatrixWorld(true);
  const pos = new THREE.Vector3();
  const quat = new THREE.Quaternion();
  const scale = new THREE.Vector3();
  const unit = new THREE.Vector3(1, 1, 1);
  const mat = new THREE.Matrix4();

  object.traverse((obj) => {
    if (!obj.isMesh || !obj.geometry) return;
    const geo = obj.geometry;
    if (!geo.boundingBox) geo.computeBoundingBox();
    if (!geo.boundingBox) return;

    obj.matrixWorld.decompose(pos, quat, scale);
    const uniform = (
      Math.abs(scale.x) + Math.abs(scale.y) + Math.abs(scale.z)
    ) / 3;
    // Ignore Meshy cm→m Armature scale on skinned bind-pose meter geometry.
    const useUnitScale = obj.isSkinnedMesh && uniform > 0 && uniform < 0.05;
    mat.compose(pos, quat, useUnitScale ? unit : scale);

    const meshBox = geo.boundingBox.clone();
    meshBox.applyMatrix4(mat);
    box.union(meshBox);
  });
  return box;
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
