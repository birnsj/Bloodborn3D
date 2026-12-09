/**
 * Preview-only skin-weight heat map on SkinnedMesh geometry.
 * Vertex color = blend of per-bone hues by skinWeight (classic multi-bone display).
 */

import * as THREE from 'three';

const _color = new THREE.Color();
const _accum = new THREE.Color();
const _bone = new THREE.Color();

/**
 * Stable hue for a bone index (golden-angle spacing).
 * @param {number} boneIndex
 * @param {THREE.Color} target
 */
export function boneIndexToColor(boneIndex, target = _color) {
  const i = Math.max(0, Number(boneIndex) || 0);
  const hue = (i * 0.61803398875) % 1;
  return target.setHSL(hue, 0.85, 0.5);
}

/**
 * Write vertex colors from skinIndex / skinWeight. Returns false if not skinned.
 * @param {THREE.BufferGeometry} geometry
 * @returns {boolean}
 */
export function fillSkinWeightVertexColors(geometry) {
  const pos = geometry?.attributes?.position;
  const skinIndex = geometry?.attributes?.skinIndex;
  const skinWeight = geometry?.attributes?.skinWeight;
  if (!pos || !skinIndex || !skinWeight) return false;

  const count = pos.count;
  let colors = geometry.getAttribute('color');
  if (!colors || colors.count !== count || colors.itemSize < 3) {
    colors = new THREE.BufferAttribute(new Float32Array(count * 3), 3);
    geometry.setAttribute('color', colors);
  }

  for (let i = 0; i < count; i += 1) {
    _accum.setRGB(0, 0, 0);
    let sum = 0;
    for (let k = 0; k < 4; k += 1) {
      const w = skinWeight.getComponent(i, k);
      if (!(w > 1e-6)) continue;
      const bi = skinIndex.getComponent(i, k);
      boneIndexToColor(bi, _bone);
      _accum.r += _bone.r * w;
      _accum.g += _bone.g * w;
      _accum.b += _bone.b * w;
      sum += w;
    }
    if (sum > 1e-6 && sum < 0.999) {
      _accum.multiplyScalar(1 / sum);
    } else if (!(sum > 1e-6)) {
      _accum.setRGB(0.15, 0.15, 0.18);
    }
    colors.setXYZ(i, _accum.r, _accum.g, _accum.b);
  }
  colors.needsUpdate = true;
  return true;
}

/**
 * Apply weight visualization materials. Call clearSkinWeightVisualization to restore.
 * @param {THREE.Object3D} root
 * @param {{ wireframe?: boolean }} [opts]
 * @returns {{ meshes: { mesh: THREE.Mesh, materials: any }[] }}
 */
export function applySkinWeightVisualization(root, { wireframe = false } = {}) {
  const meshes = [];
  if (!root) return { meshes };

  root.traverse((obj) => {
    if (!obj.isSkinnedMesh || !obj.skeleton?.bones?.length) return;
    if (!fillSkinWeightVertexColors(obj.geometry)) return;

    const prev = obj.material;
    meshes.push({
      mesh: obj,
      materials: Array.isArray(prev) ? prev.slice() : prev,
    });

    const mat = new THREE.MeshBasicMaterial({
      vertexColors: true,
      side: THREE.DoubleSide,
      wireframe: Boolean(wireframe),
    });
    mat.userData.bbSkinWeightViz = true;
    // Keep skinning path for SkinnedMesh (Three enables it from the mesh type).
    obj.material = mat;
  });

  return { meshes };
}

/**
 * Toggle wireframe on an active weight-viz handle (weights + wireframe together).
 * @param {{ meshes?: { mesh: THREE.Mesh }[] }|null} handle
 * @param {boolean} wireframe
 */
export function setSkinWeightWireframe(handle, wireframe) {
  const on = Boolean(wireframe);
  const list = handle?.meshes;
  if (!list?.length) return;
  for (const entry of list) {
    const mats = Array.isArray(entry.mesh?.material)
      ? entry.mesh.material
      : [entry.mesh?.material];
    for (const mat of mats) {
      if (!mat?.userData?.bbSkinWeightViz) continue;
      if (mat.wireframe === on) continue;
      mat.wireframe = on;
      mat.needsUpdate = true;
    }
  }
}

/**
 * Restore materials from applySkinWeightVisualization.
 * @param {{ meshes?: { mesh: THREE.Mesh, materials: any }[] }|null} handle
 */
export function clearSkinWeightVisualization(handle) {
  const list = handle?.meshes;
  if (!list?.length) return;
  for (const entry of list) {
    const mesh = entry.mesh;
    if (!mesh) continue;
    const current = mesh.material;
    mesh.material = entry.materials;
    disposeWeightMaterial(current);
  }
  handle.meshes = [];
}

function disposeWeightMaterial(mat) {
  if (!mat) return;
  const list = Array.isArray(mat) ? mat : [mat];
  for (const m of list) {
    if (m?.userData?.bbSkinWeightViz) m.dispose?.();
  }
}
