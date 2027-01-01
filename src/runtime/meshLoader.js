import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneSkinnedHierarchy } from 'three/addons/utils/SkeletonUtils.js';
import { validateMeshScale, metersToEditorSize } from '../assets/assetCatalog.js';
import { createRetryableCache } from './retryableCache.js';
import {
  disposeSharedSubtree,
  markOwnedGpuResource,
  markSharedGpuResource,
  markSharedMaterialTextures,
  markSharedSubtree,
} from './gpuResources.js';
import { configureGltfLoaderCompression } from './gltfCompression.js';
import { captureSkeletonRest } from './play/characterPrefabSkeletonFollow.js';

const gltfLoader = new GLTFLoader();
const meshCache = createRetryableCache();
/** url → latest successful load meta (bounds + center) for sync physics peek. */
const meshMetaByUrl = new Map();
/** url → cached glTF scene root for sync collider extraction (Batch 6). */
const meshSceneByUrl = new Map();

let compressionConfigured = null;

function ensureCompressionConfigured(renderer = null) {
  if (!compressionConfigured) {
    compressionConfigured = configureGltfLoaderCompression(gltfLoader, { renderer });
  }
  return compressionConfigured;
}

/**
 * Load a glTF/GLB asset. Geometry stays in meters (Three.js / Rapier space).
 * Actor transforms convert editor units → meters at the SceneView boundary.
 * No arbitrary rescale is applied.
 * Batch 7: DRACO / Meshopt / KTX2 decode via local /vendor libs.
 */
export function loadGltfScene(url, { renderer = null } = {}) {
  if (!url) return Promise.resolve(null);
  // Failed loads resolve null and are evicted, so a later request retries.
  return meshCache.get(url, () => ensureCompressionConfigured(renderer).then(() => new Promise((resolve) => {
    gltfLoader.load(
      url,
      (gltf) => {
        const root = gltf.scene || gltf.scenes?.[0];
        if (!root) {
          resolve(null);
          return;
        }
        const box = new THREE.Box3().setFromObject(root);
        const size = new THREE.Vector3();
        const center = new THREE.Vector3();
        box.getSize(size);
        box.getCenter(center);
        const meta = {
          unitAssumption: 'meters',
          editorUnitsPerMeter: 100,
          boundingBoxMeters: { x: size.x, y: size.y, z: size.z },
          // Local AABB center relative to the glTF root (may be off-origin).
          boundingBoxCenterMeters: { x: center.x, y: center.y, z: center.z },
          boundingBoxEditor: metersToEditorSize({ x: size.x, y: size.y, z: size.z }),
          triangles: countTriangles(root),
          vertices: countVertices(root),
          meshCount: countMeshes(root),
        };
        const validation = validateMeshScale(meta);
        // Geometries/materials stay in the cache — mark shared before cloning out.
        markSharedSubtree(root, { materials: true });
        meshMetaByUrl.set(url, meta);
        meshSceneByUrl.set(url, root);
        resolve({
          scene: root,
          animations: gltf.animations || [],
          meta,
          validation,
        });
      },
      undefined,
      () => resolve(null),
    );
  })));
}

function cloneCachedMeshRoot(scene) {
  // Object3D.clone breaks SkinnedMesh bone bindings (SkeletonHelper / skinning go dead).
  // SkeletonUtils.clone rebinds skeletons to the cloned hierarchy.
  let hasSkinned = false;
  scene.traverse((obj) => {
    if (obj.isSkinnedMesh) hasSkinned = true;
  });
  const clone = hasSkinned
    ? cloneSkinnedHierarchy(scene)
    : scene.clone(true);
  clone.traverse((obj) => {
    if (obj.isMesh) {
      obj.castShadow = true;
      obj.receiveShadow = true;
      // Geometry remains shared with the cache; never dispose on instance teardown.
      if (obj.geometry) markSharedGpuResource(obj.geometry);
      if (obj.material) {
        // Clone materials so per-instance edits cannot mutate the cache, but keep
        // map textures shared — disposing one instance must not free GLB maps.
        const cloneMat = (m) => {
          const owned = markOwnedGpuResource(m.clone());
          markSharedMaterialTextures(owned);
          return owned;
        };
        if (Array.isArray(obj.material)) {
          obj.material = obj.material.map(cloneMat);
        } else {
          obj.material = cloneMat(obj.material);
        }
      }
    }
  });
  // Rest poses must be captured before Play or preview animation moves the bones.
  if (hasSkinned) captureSkeletonRest(clone);
  return clone;
}

export async function cloneLoadedMesh(url) {
  const loaded = await loadGltfScene(url);
  if (!loaded?.scene) return null;
  return {
    root: cloneCachedMeshRoot(loaded.scene),
    meta: loaded.meta,
    validation: loaded.validation,
    // Clips are data (not GPU); share the cached AnimationClip list for Play mixers.
    animations: loaded.animations || [],
  };
}

/** Clone a cached glTF immediately. Returns null until the first load finishes. */
export function cloneLoadedMeshSync(url) {
  const scene = peekLoadedMeshScene(url);
  if (!scene) return null;
  return {
    root: cloneCachedMeshRoot(scene),
    meta: peekLoadedMeshMeta(url),
    validation: { ok: true },
    animations: [],
  };
}

/**
 * Drop cached GLTF roots. When `dispose` is true (default), frees shared GPU
 * resources on those roots. Only safe when no live actor / preview still
 * references the cached geometries (tests, C5 soak reset after unload).
 */
export function clearMeshCache({ dispose = true } = {}) {
  if (dispose) {
    for (const root of meshSceneByUrl.values()) {
      disposeSharedSubtree(root);
    }
  }
  meshCache.clear();
  meshMetaByUrl.clear();
  meshSceneByUrl.clear();
}

export function getMeshCacheSize() {
  return meshSceneByUrl.size;
}

export function getMeshCacheKeys() {
  return [...meshSceneByUrl.keys()];
}

/**
 * A moved or renamed mesh keeps its bytes, so its cached glTF follows it to the
 * new path. Disposing here would free geometry that live actors still draw: the
 * next frame uploads it again and nothing would ever release it.
 * @returns {Promise<number>} relocated entry count
 */
export async function relocateMeshCache(fromPath, toPath) {
  if (!fromPath || !toPath || fromPath === toPath) return 0;
  let relocated = 0;
  for (const url of meshCache.keys()) {
    if (!url.includes(fromPath)) continue;
    // Wait for a pending load first; a failed one is evicted and has nothing to move.
    if (!(await meshCache.get(url, () => null))) continue;
    const next = url.replace(fromPath, toPath);
    if (!meshCache.rename(url, next)) continue;
    meshSceneByUrl.set(next, meshSceneByUrl.get(url));
    meshSceneByUrl.delete(url);
    meshMetaByUrl.set(next, meshMetaByUrl.get(url));
    meshMetaByUrl.delete(url);
    relocated += 1;
  }
  return relocated;
}

/**
 * Synchronous peek at cached glTF meta (bounds + center) if already loaded.
 */
export function peekLoadedMeshMeta(url) {
  if (!url) return null;
  return meshMetaByUrl.get(url) || null;
}

/**
 * Synchronous peek at cached glTF scene root if already loaded (Batch 6 collision).
 * Returns null when not cached — callers must fall back to AABB.
 */
export function peekLoadedMeshScene(url) {
  if (!url) return null;
  return meshSceneByUrl.get(url) || null;
}

/** Test / tooling: seed sync meta without a full glTF fetch. */
export function seedLoadedMeshMeta(url, meta) {
  if (!url || !meta) return;
  meshMetaByUrl.set(url, meta);
}

/** Test / tooling: seed cached scene root for sync collider extraction. */
export function seedLoadedMeshScene(url, sceneRoot) {
  if (!url || !sceneRoot) return;
  meshSceneByUrl.set(url, sceneRoot);
}

function countTriangles(root) {
  let tris = 0;
  root.traverse((obj) => {
    if (!obj.isMesh || !obj.geometry) return;
    const index = obj.geometry.index;
    if (index) tris += index.count / 3;
    else {
      const pos = obj.geometry.attributes.position;
      if (pos) tris += pos.count / 3;
    }
  });
  return Math.round(tris);
}

function countVertices(root) {
  let verts = 0;
  root.traverse((obj) => {
    if (!obj.isMesh || !obj.geometry) return;
    const pos = obj.geometry.attributes?.position;
    if (pos) verts += pos.count;
  });
  return verts;
}

function countMeshes(root) {
  let n = 0;
  root.traverse((obj) => {
    if (obj.isMesh) n += 1;
  });
  return n;
}

export { countTriangles };
