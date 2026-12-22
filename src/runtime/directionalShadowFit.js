/**
 * Directional shadow cameras sit on the light and look at a target about 1 m away.
 * The authored near plane (0.5 m) and ±size box then miss anything beside or behind
 * that short aim, so a roof stops casting and the room under it stays sunlit.
 *
 * Each frame the live camera is expanded just enough to hold the shadow casters
 * and receivers. Authored near / far / size stay the minimum. Level data is not written.
 */
import * as THREE from 'three';

const MARGIN_METERS = 1;
const MAX_FIT_RADIUS_METERS = 2000;

const _bounds = new THREE.Box3();
const _corner = new THREE.Vector3();
const _lightPos = new THREE.Vector3();
const _targetPos = new THREE.Vector3();
const _forward = new THREE.Vector3();
const _right = new THREE.Vector3();
const _up = new THREE.Vector3();
const _worldUp = new THREE.Vector3(0, 1, 0);
const _sphere = new THREE.Sphere();

function chainVisible(obj) {
  let node = obj;
  while (node) {
    if (node.visible === false) return false;
    node = node.parent;
  }
  return true;
}

function rememberAuthored(light) {
  const cam = light.shadow?.camera;
  if (!cam || light.userData.bbShadowCameraAuthored) return light.userData.bbShadowCameraAuthored;
  const authored = {
    near: cam.near,
    far: cam.far,
    size: Math.max(Math.abs(cam.right), Math.abs(cam.left), Math.abs(cam.top), Math.abs(cam.bottom)),
  };
  light.userData.bbShadowCameraAuthored = authored;
  return authored;
}

/** Stamp the authored directional shadow frustum so a later fit can expand from it. */
export function stampDirectionalShadowAuthored(light, { near, far, size }) {
  if (!light?.isDirectionalLight) return;
  light.userData.bbShadowCameraAuthored = {
    near: Number(near),
    far: Number(far),
    size: Number(size),
  };
}

function includeMesh(mesh) {
  if (!mesh.isMesh || !chainVisible(mesh)) return false;
  if (!mesh.castShadow && !mesh.receiveShadow) return false;
  if (mesh.userData?.bbSkipShadowFit) return false;
  if (!mesh.geometry) return false;
  if (!mesh.geometry.boundingSphere) mesh.geometry.computeBoundingSphere();
  const radius = mesh.geometry.boundingSphere?.radius ?? 0;
  const scale = Math.max(
    Math.abs(mesh.scale?.x ?? 1),
    Math.abs(mesh.scale?.y ?? 1),
    Math.abs(mesh.scale?.z ?? 1),
  );
  // Procedural sky domes are enormous and must not own the shadow frustum.
  if (radius * scale > MAX_FIT_RADIUS_METERS) return false;
  return true;
}

/** World bounds of shadow casters and receivers, or null when the scene has none. */
export function collectShadowFitBounds(scene, target = _bounds) {
  target.makeEmpty();
  if (!scene) return null;
  let found = false;
  scene.traverse((obj) => {
    if (!includeMesh(obj)) return;
    obj.updateWorldMatrix(true, false);
    if (!obj.geometry.boundingBox) obj.geometry.computeBoundingBox();
    const box = obj.geometry.boundingBox;
    if (!box || box.isEmpty()) return;
    _sphere.center.copy(box.min).add(box.max).multiplyScalar(0.5).applyMatrix4(obj.matrixWorld);
    target.expandByPoint(_sphere.center);
    for (const x of [box.min.x, box.max.x]) {
      for (const y of [box.min.y, box.max.y]) {
        for (const z of [box.min.z, box.max.z]) {
          _corner.set(x, y, z).applyMatrix4(obj.matrixWorld);
          target.expandByPoint(_corner);
        }
      }
    }
    found = true;
  });
  return found ? target : null;
}

function fitOne(light, bounds) {
  const cam = light.shadow?.camera;
  const target = light.target;
  if (!cam || !target) return false;
  const authored = rememberAuthored(light);
  light.updateWorldMatrix(true, false);
  target.updateWorldMatrix(true, false);
  _lightPos.setFromMatrixPosition(light.matrixWorld);
  _targetPos.setFromMatrixPosition(target.matrixWorld);
  _forward.copy(_targetPos).sub(_lightPos);
  if (_forward.lengthSq() < 1e-10) return false;
  _forward.normalize();
  _right.crossVectors(_forward, _worldUp);
  if (_right.lengthSq() < 1e-8) _right.set(1, 0, 0);
  else _right.normalize();
  _up.crossVectors(_right, _forward).normalize();

  let minDepth = Infinity;
  let maxDepth = -Infinity;
  let maxLat = 0;
  for (const x of [bounds.min.x, bounds.max.x]) {
    for (const y of [bounds.min.y, bounds.max.y]) {
      for (const z of [bounds.min.z, bounds.max.z]) {
        _corner.set(x, y, z).sub(_lightPos);
        const depth = _corner.dot(_forward);
        const latX = Math.abs(_corner.dot(_right));
        const latY = Math.abs(_corner.dot(_up));
        if (depth < minDepth) minDepth = depth;
        if (depth > maxDepth) maxDepth = depth;
        if (latX > maxLat) maxLat = latX;
        if (latY > maxLat) maxLat = latY;
      }
    }
  }
  if (!Number.isFinite(minDepth) || !Number.isFinite(maxDepth)) return false;

  const near = Math.min(authored.near, minDepth - MARGIN_METERS);
  const far = Math.max(authored.far, maxDepth + MARGIN_METERS, near + 0.1);
  const size = Math.max(authored.size, maxLat + MARGIN_METERS);
  const changed = cam.near !== near || cam.far !== far || cam.right !== size || cam.left !== -size;
  if (!changed) return false;
  cam.near = near;
  cam.far = far;
  cam.left = -size;
  cam.right = size;
  cam.top = size;
  cam.bottom = -size;
  cam.updateProjectionMatrix();
  return true;
}

/**
 * Expand every shadow-casting directional light so `scene` fits in its frustum.
 * @returns {number} lights whose camera changed
 */
export function fitDirectionalShadowCameras(scene) {
  const bounds = collectShadowFitBounds(scene);
  if (!bounds) return 0;
  let changed = 0;
  scene.traverse((obj) => {
    if (!obj.isDirectionalLight || !obj.castShadow || !obj.visible) return;
    if (fitOne(obj, bounds)) changed += 1;
  });
  return changed;
}
