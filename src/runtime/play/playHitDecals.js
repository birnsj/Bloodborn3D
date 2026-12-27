/**
 * Play / player bullet-hit decals.
 * A surface with no hit decal uses Bullet Hit 01, or cycles 01–04 when that material asks.
 * `none` leaves the surface unmarked. A weapon override still wins.
 */
import * as THREE from 'three';
import { rebuildDecalGeometry } from '../createThreeEnvironment.js';
import { createThreeMaterial } from '../materialFactory.js';
import { markOwnedGpuResource, disposeOwnedGeometry, disposeOwnedMaterial } from '../gpuResources.js';
import {
  defaultHitDecalMaterialId,
  isHitDecalNone,
} from '../../materials/hitDecalDefaults.js';
import { resolvePlayHitMaterial } from './hitMaterial.js';

export const HIT_DECAL_SIZE_EU = Object.freeze({ x: 16, y: 16, z: 10 });
export const MAX_HIT_DECALS = 48;

/**
 * Surface material owns the hole, variation, and rotation.
 * `none` stays unmarked. A surface hole, Cycle, or Step wins.
 * An empty surface hole uses the equipped weapon, then Bullet Hit 01.
 * @param {object|null} surfaceDef
 * @param {{ hitDecalMaterialId?: string|null, hitDecalVariation?: string, weaponHitDecalMaterialId?: string|null }|null} [weapon]
 * @param {number} [fallbackIndex]
 */
export function resolveHitDecalMaterialId(surfaceDef, weapon = null, fallbackIndex = 0) {
  const id = typeof surfaceDef?.hitDecalMaterialId === 'string'
    ? surfaceDef.hitDecalMaterialId.trim()
    : '';
  if (isHitDecalNone(id)) return null;
  if (surfaceDef?.hitDecalVariation === 'cycle') return defaultHitDecalMaterialId(fallbackIndex);
  if (id) return id;
  const weaponId = typeof weapon?.hitDecalMaterialId === 'string' && weapon.hitDecalMaterialId.trim()
    ? weapon.hitDecalMaterialId.trim()
    : (typeof weapon?.weaponHitDecalMaterialId === 'string' ? weapon.weaponHitDecalMaterialId.trim() : '');
  if (weapon?.hitDecalVariation === 'cycle') return defaultHitDecalMaterialId(fallbackIndex);
  if (weaponId && !isHitDecalNone(weaponId)) return weaponId;
  return defaultHitDecalMaterialId(0);
}

function surfaceOwnsHitDecal(surfaceDef) {
  const id = typeof surfaceDef?.hitDecalMaterialId === 'string'
    ? surfaceDef.hitDecalMaterialId.trim()
    : '';
  return Boolean(id) || surfaceDef?.hitDecalVariation === 'cycle' || surfaceDef?.hitDecalRotation === 'step';
}

export function hitDecalOrientation(normal, rollRadians = 0) {
  const n = new THREE.Vector3(
    Number(normal?.x) || 0,
    Number(normal?.y) || 0,
    Number(normal?.z) || 1,
  );
  if (n.lengthSq() < 1e-8) n.set(0, 0, 1);
  n.normalize();
  const up = Math.abs(n.y) > 0.92 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(0, 1, 0);
  const look = new THREE.Matrix4().lookAt(new THREE.Vector3(0, 0, 0), n, up);
  const quat = new THREE.Quaternion().setFromRotationMatrix(look);
  if (rollRadians) {
    quat.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), rollRadians));
  }
  return new THREE.Euler().setFromQuaternion(quat);
}

export function findHitTargetMesh(sceneView, actorId, pointMeters) {
  const group = sceneView?._actorMeshes?.get?.(actorId)?.group;
  if (!group) return null;
  const point = new THREE.Vector3(
    Number(pointMeters?.x) || 0,
    Number(pointMeters?.y) || 0,
    Number(pointMeters?.z) || 0,
  );
  let best = null;
  let bestDist = Infinity;
  group.traverse((obj) => {
    if (!obj?.isMesh || obj.userData?.editorOnly || obj.userData?.bbHitDecal) return;
    if (obj.userData?.pickable === false) return;
    obj.updateWorldMatrix(true, false);
    const box = new THREE.Box3().setFromObject(obj);
    if (box.isEmpty()) return;
    const dist = box.distanceToPoint(point);
    if (dist < bestDist) {
      bestDist = dist;
      best = obj;
    }
  });
  return bestDist <= 0.08 ? best : best;
}

/**
 * @param {{
 *   world: object,
 *   sceneView: object,
 *   getMaterialDefinition?: (id: string) => Promise<object|null>|object|null,
 *   getTextureUrl?: (id: string) => string|null,
 * }} options
 */
export function createPlayHitDecals({
  world,
  sceneView,
  getMaterialDefinition = null,
  getTextureUrl = null,
} = {}) {
  const live = [];
  let disposed = false;
  let serial = 0;

  function evictOldest() {
    while (live.length > MAX_HIT_DECALS) {
      const oldest = live.shift();
      disposeDecal(oldest);
    }
  }

  function disposeDecal(entry) {
    if (!entry) return;
    try { entry.mesh?.parent?.remove(entry.mesh); } catch { /* ignore */ }
    disposeOwnedGeometry(entry.mesh?.geometry);
    disposeOwnedMaterial(entry.material);
  }

  async function loadDef(id) {
    if (!id || typeof getMaterialDefinition !== 'function') return null;
    try {
      return await getMaterialDefinition(id);
    } catch {
      return null;
    }
  }

  return {
    async spawn(hit, weapon = null) {
      if (disposed || !hit) return false;
      const resolved = resolvePlayHitMaterial(world, hit);
      if (!resolved?.actor) return false;
      const surfaceDef = resolved.materialId ? await loadDef(resolved.materialId) : null;
      const decalId = resolveHitDecalMaterialId(surfaceDef, weapon, serial);
      if (!decalId) return false;
      const decalDef = await loadDef(decalId);
      if (!decalDef || disposed) return false;

      const target = findHitTargetMesh(sceneView, resolved.actor?.id, hit.point);
      if (!target) return false;

      const material = await createThreeMaterial(decalDef, (id) => getTextureUrl?.(id) || null);
      if (disposed) {
        disposeOwnedMaterial(material);
        return false;
      }
      markOwnedGpuResource(material);
      material.polygonOffset = true;
      material.polygonOffsetFactor = -4;
      material.polygonOffsetUnits = -4;
      material.depthWrite = false;
      material.transparent = true;

      const root = new THREE.Group();
      root.userData.bbDecalMaterial = material;
      const pos = new THREE.Vector3(hit.point.x, hit.point.y, hit.point.z);
      const rotation = surfaceOwnsHitDecal(surfaceDef)
        ? surfaceDef?.hitDecalRotation
        : (weapon?.hitDecalRotation || surfaceDef?.hitDecalRotation);
      const roll = rotation === 'step' ? (serial % 8) * (Math.PI / 8) : 0;
      const orient = hitDecalOrientation(hit.normal, roll);
      serial += 1;
      target.updateWorldMatrix(true, false);
      const projected = rebuildDecalGeometry(root, target, pos, orient, HIT_DECAL_SIZE_EU);
      const mesh = root.userData.bbDecalMesh || null;
      if (!projected || !mesh) {
        disposeOwnedMaterial(material);
        return false;
      }
      mesh.userData.bbHitDecal = true;
      mesh.userData.pickable = false;
      mesh.userData.editorOnly = true;
      // DecalGeometry vertices are world-space, so the stamp must sit on the scene,
      // not under the hit mesh (that would apply the wall transform twice).
      const scene = sceneView?.scene;
      if (scene) {
        mesh.parent?.remove(mesh);
        scene.add(mesh);
      }
      live.push({ mesh, material });
      evictOldest();
      return true;
    },

    list() {
      return live.map((entry) => entry.mesh);
    },

    dispose() {
      disposed = true;
      while (live.length) disposeDecal(live.pop());
    },
  };
}
