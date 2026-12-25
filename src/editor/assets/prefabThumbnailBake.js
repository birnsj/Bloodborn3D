/**
 * Bake Asset Viewer thumbnails for prefab assets (browser WebGL).
 * StaticMesh actors use the mesh GLB; Brush / Column use simple solids.
 */
import * as THREE from 'three';
import { toMeters } from '../../core/units.js';
import { cloneLoadedMesh } from '../../runtime/meshLoader.js';
import { disposeObjectTree } from '../../runtime/gpuResources.js';
import { createModularPieceGeometry } from '../../runtime/modularPieceGeometry.js';
import { MESH_THUMB_SIZE } from './meshThumbnailBake.js';

export const PREFAB_THUMB_SIZE = MESH_THUMB_SIZE;

const pendingIds = new Set();
let queue = Promise.resolve();

function applyActorPose(object3d, actor) {
  const pos = actor?.transform?.position || { x: 0, y: 0, z: 0 };
  const rot = actor?.transform?.rotation || { x: 0, y: 0, z: 0 };
  const scl = actor?.transform?.scale || { x: 1, y: 1, z: 1 };
  object3d.position.set(toMeters(pos.x), toMeters(pos.y), toMeters(pos.z));
  object3d.rotation.set(
    THREE.MathUtils.degToRad(rot.x || 0),
    THREE.MathUtils.degToRad(rot.y || 0),
    THREE.MathUtils.degToRad(rot.z || 0),
  );
  object3d.scale.set(
    Number.isFinite(scl.x) ? scl.x : 1,
    Number.isFinite(scl.y) ? scl.y : 1,
    Number.isFinite(scl.z) ? scl.z : 1,
  );
}

function solidMaterial(colorHex) {
  let color = 0x8a9099;
  try {
    if (colorHex) color = new THREE.Color(colorHex).getHex();
  } catch {
    /* keep default */
  }
  return new THREE.MeshStandardMaterial({
    color,
    roughness: 0.75,
    metalness: 0.05,
  });
}

/**
 * @param {object} definition prefab definition
 * @param {(meshAssetId: string) => string|null} resolveMeshUrl
 * @param {{ size?: number }} [opts]
 * @returns {Promise<Blob>}
 */
export async function bakePrefabThumbnailBlob(
  definition,
  resolveMeshUrl,
  { size = PREFAB_THUMB_SIZE } = {},
) {
  if (!definition) throw new Error('Missing prefab definition for thumbnail');
  if (typeof document === 'undefined') {
    throw new Error('Prefab thumbnails require a browser WebGL context');
  }

  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;

  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: true,
    preserveDrawingBuffer: true,
    powerPreference: 'low-power',
  });
  renderer.setSize(size, size, false);
  renderer.setPixelRatio(1);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.setClearColor(0x141820, 1);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x141820);

  const camera = new THREE.PerspectiveCamera(35, 1, 0.01, 500);
  scene.add(new THREE.AmbientLight(0xffffff, 0.6));
  const key = new THREE.DirectionalLight(0xffffff, 0.95);
  key.position.set(2.5, 4, 3);
  scene.add(key);
  const fill = new THREE.DirectionalLight(0xa8b8d0, 0.4);
  fill.position.set(-2, 1.5, -2.5);
  scene.add(fill);

  const root = new THREE.Group();
  scene.add(root);
  const owned = [];

  try {
    const actors = Array.isArray(definition.actors) ? definition.actors : [];
    for (const actor of actors) {
      if (!actor || actor.visible === false) continue;
      for (const comp of actor.components || []) {
        if (!comp || comp.enabled === false) continue;

        if (comp.type === 'StaticMesh' && comp.assetId) {
          const url = typeof resolveMeshUrl === 'function'
            ? resolveMeshUrl(String(comp.assetId))
            : null;
          if (!url) continue;
          const loaded = await cloneLoadedMesh(url);
          if (!loaded?.root) continue;
          applyActorPose(loaded.root, actor);
          root.add(loaded.root);
          owned.push(loaded.root);
          continue;
        }

        if (comp.type === 'Brush' && comp.size) {
          const sx = Math.max(toMeters(comp.size.x || 1), 0.01);
          const sy = Math.max(toMeters(comp.size.y || 1), 0.01);
          const sz = Math.max(toMeters(comp.size.z || 1), 0.01);
          const mesh = new THREE.Mesh(
            new THREE.BoxGeometry(sx, sy, sz),
            solidMaterial(comp.color),
          );
          applyActorPose(mesh, actor);
          root.add(mesh);
          owned.push(mesh);
          continue;
        }

        if (comp.type === 'ModularPiece') {
          const geometry = createModularPieceGeometry(comp);
          if (!geometry) continue;
          const mesh = new THREE.Mesh(geometry, solidMaterial(comp.color));
          applyActorPose(mesh, actor);
          root.add(mesh);
          owned.push(mesh);
          continue;
        }

        if (comp.type === 'Column') {
          const radius = Math.max(toMeters(comp.radius || 25), 0.01);
          const height = Math.max(toMeters(comp.height || 300), 0.01);
          const mesh = new THREE.Mesh(
            new THREE.CylinderGeometry(radius, radius, height, 24),
            solidMaterial(comp.color || '#9aa3ad'),
          );
          applyActorPose(mesh, actor);
          // Columns are usually pivot at base; CylinderGeometry is centered.
          mesh.position.y += height * 0.5 * (Number.isFinite(actor?.transform?.scale?.y)
            ? actor.transform.scale.y
            : 1);
          root.add(mesh);
          owned.push(mesh);
        }
      }
    }

    if (owned.length === 0) {
      // Empty / unsupported prefab — small placeholder cube so tiles aren't blank.
      const placeholder = new THREE.Mesh(
        new THREE.BoxGeometry(0.4, 0.4, 0.4),
        solidMaterial('#5a6570'),
      );
      root.add(placeholder);
      owned.push(placeholder);
    }

    const box = new THREE.Box3().setFromObject(root);
    const sizeVec = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(sizeVec);
    box.getCenter(center);
    root.position.sub(center);

    const maxDim = Math.max(sizeVec.x, sizeVec.y, sizeVec.z, 0.001);
    const dist = maxDim * 2.35;
    camera.position.set(dist * 0.85, dist * 0.55, dist);
    camera.lookAt(0, 0, 0);
    camera.updateProjectionMatrix();

    renderer.render(scene, camera);

    const blob = await new Promise((resolve, reject) => {
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error('toBlob failed for prefab thumbnail'))),
        'image/png',
      );
    });
    return blob;
  } finally {
    for (const obj of owned) {
      root.remove(obj);
      disposeObjectTree(obj);
    }
    renderer.dispose();
  }
}

/**
 * @param {object} entry registry prefab
 * @param {object|null} definition
 * @param {(id: string, blob: Blob) => Promise<object>} uploadPrefabPreview
 * @param {(meshAssetId: string) => string|null} resolveMeshUrl
 */
export function enqueuePrefabThumbnailBake(
  entry,
  definition,
  uploadPrefabPreview,
  resolveMeshUrl,
) {
  if (!entry?.id || entry.kind !== 'prefab') return Promise.resolve(null);
  if (entry.meta?.previewPath) return Promise.resolve(null);
  if (pendingIds.has(entry.id)) return Promise.resolve(null);
  if (!definition) return Promise.resolve(null);

  pendingIds.add(entry.id);
  queue = queue
    .then(async () => {
      if (entry.meta?.previewPath) return null;
      const blob = await bakePrefabThumbnailBlob(definition, resolveMeshUrl);
      return uploadPrefabPreview(entry.id, blob);
    })
    .catch((err) => {
      console.warn(`[prefab-thumb] ${entry.id}:`, err?.message || err);
      return null;
    })
    .finally(() => {
      pendingIds.delete(entry.id);
    });
  return queue;
}

/** Enqueue bakes for every prefab missing previewPath. */
export function enqueueMissingPrefabThumbnails(
  registry,
  prefabDefs,
  uploadPrefabPreview,
  resolveMeshUrl,
) {
  const assets = Array.isArray(registry?.assets) ? registry.assets : [];
  let last = Promise.resolve(null);
  for (const entry of assets) {
    if (entry?.kind !== 'prefab' || entry.meta?.previewPath) continue;
    const def = prefabDefs?.[entry.id] || null;
    if (!def) continue;
    last = enqueuePrefabThumbnailBake(entry, def, uploadPrefabPreview, resolveMeshUrl);
  }
  return last;
}
