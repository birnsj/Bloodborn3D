/**
 * Place a character GLB in the mesh slot.
 * The capsule root is mid-body. Feet should sit on the capsule bottom.
 * Tripo (and other) exports are often centered and far from human height.
 * Meshy imports are already feet-at-origin and ~1.75 m bind-pose; do not
 * trust Armature 0.01 × geometry AABB (that looks like ~1.7 cm and would
 * rescale the skinned mesh ~100×).
 */

import * as THREE from 'three';
import { toMeters } from '../../core/units.js';
import { computeCharacterMeshBounds } from './characterMeshBounds.js';

const _center = new THREE.Vector3();

/**
 * @param {import('three').Object3D} root
 * @param {number} capsuleHeightEditorUnits
 */
export function seatCharacterMesh(root, capsuleHeightEditorUnits = 160) {
  if (!root) return;
  const capsuleH = Math.max(0.05, toMeters(capsuleHeightEditorUnits));
  const feetY = -capsuleH * 0.5;
  root.position.set(0, 0, 0);
  root.scale.set(1, 1, 1);
  root.updateMatrixWorld(true);

  const box = computeCharacterMeshBounds(root);
  if (box.isEmpty()) {
    root.position.set(0, feetY, 0);
    root.userData.bbSeatLocal = { x: 0, y: feetY, z: 0 };
    return;
  }

  const height = box.max.y - box.min.y;
  let scale = 1;
  if (height > 1e-4) {
    const ratio = capsuleH / height;
    // Leave near-human meshes (Meshy ~1.75 m in a 1.6 m capsule) alone.
    if (ratio < 0.75 || ratio > 1.25) scale = ratio;
  }
  root.scale.set(scale, scale, scale);
  root.updateMatrixWorld(true);

  const seated = computeCharacterMeshBounds(root);
  if (seated.isEmpty()) {
    root.position.set(0, feetY, 0);
    root.userData.bbSeatLocal = { x: 0, y: feetY, z: 0 };
    return;
  }

  seated.getCenter(_center);
  const x = -_center.x;
  const y = feetY - seated.min.y;
  const z = -_center.z;
  root.position.set(x, y, z);
  root.userData.bbSeatLocal = { x, y, z };
}
