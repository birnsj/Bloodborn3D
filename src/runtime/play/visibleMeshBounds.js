/**
 * World AABB from visible Mesh geometry only.
 * Particle Points park unused muzzle-flash sprites at y = -9999, so Box3.setFromObject
 * inflates a hold or pawn to thousands of meters.
 */
import * as THREE from 'three';

const _meshBox = new THREE.Box3();

function ancestorHidden(obj, stop) {
  let parent = obj.parent;
  while (parent && parent !== stop) {
    if (parent.visible === false) return true;
    parent = parent.parent;
  }
  return false;
}

/**
 * Union visible Mesh bounds under `root` into `box`.
 * @param {THREE.Object3D|null|undefined} root
 * @param {THREE.Box3} box
 */
export function unionVisibleMeshWorldBounds(root, box) {
  if (!root || !box) return;
  root.updateMatrixWorld(true);
  root.traverse((obj) => {
    if (!obj?.isMesh || obj.visible === false) return;
    if (ancestorHidden(obj, root)) return;
    const geom = obj.geometry;
    if (!geom) return;
    if (!geom.boundingBox) geom.computeBoundingBox?.();
    if (!geom.boundingBox || geom.boundingBox.isEmpty()) return;
    _meshBox.copy(geom.boundingBox).applyMatrix4(obj.matrixWorld);
    box.union(_meshBox);
  });
}
