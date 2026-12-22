/**
 * Hide lensflares when a solid mesh sits between the camera and the light.
 * Sprites stay depthTest:false (no floor crescents); framebuffer occlusion RTT
 * stays off (that path punched PP discs). This is a cheap ray per flare.
 */
import * as THREE from 'three';

const _origin = new THREE.Vector3();
const _target = new THREE.Vector3();
const _dir = new THREE.Vector3();
const _raycaster = new THREE.Raycaster();

/** Meters of slack so a light flush under a ceiling is not blocked by that slab. */
export const LENSFLARE_OCCLUSION_EPSILON_M = 0.08;

/**
 * @param {THREE.Object3D} root
 * @param {THREE.Mesh[]} out
 */
export function collectLensflareOccluders(root, out) {
  if (!root) return;
  root.traverse((obj) => {
    if (!obj.isMesh || !obj.visible) return;
    if (obj.userData?.editorOnly || obj.userData?.pickThrough) return;
    if (obj.userData?.bbLensflare || obj.isLensflare) return;
    if (obj.userData?.lightPickProxy) return;
    if (obj.userData?.placementIgnore) return;
    if (obj.userData?.pickable === false) return;
    // A skinned mesh is raycast vertex by vertex on the CPU (bone transform per vertex). One
    // character in third person cost about 17 ms per frame here (test-room, 2026-12-13), so
    // characters never hide a flare; walls and props do.
    if (obj.isSkinnedMesh) return;
    out.push(obj);
  });
}

/**
 * For each visible bbLensflare under `root`, hide it when the ray from `camera`
 * to the flare hits an occluder before the light.
 * Call after `setLensflarePerspectiveVisible(..., true)` so Show → Flare / ortho
 * gate still owns the first pass.
 *
 * @param {THREE.Object3D} root
 * @param {THREE.Camera} camera
 * @param {{ epsilonM?: number }} [options]
 */
export function applyLensflareWallOcclusion(root, camera, options = {}) {
  if (!root || !camera) return;
  const epsilon = Number.isFinite(options.epsilonM)
    ? Math.max(0, options.epsilonM)
    : LENSFLARE_OCCLUSION_EPSILON_M;
  const occluders = [];
  collectLensflareOccluders(root, occluders);
  if (!occluders.length) return;

  camera.getWorldPosition(_origin);

  root.traverse((obj) => {
    if (!obj.userData?.bbLensflare) return;
    // Already off for ortho / Show → Flare — leave alone.
    if (!obj.visible) return;

    obj.getWorldPosition(_target);
    _dir.subVectors(_target, _origin);
    const dist = _dir.length();
    if (dist <= epsilon) {
      obj.visible = false;
      return;
    }
    _dir.multiplyScalar(1 / dist);
    _raycaster.set(_origin, _dir);
    _raycaster.near = 0;
    _raycaster.far = dist - epsilon;
    const hits = _raycaster.intersectObjects(occluders, false);
    if (hits.length > 0) obj.visible = false;
  });
}
