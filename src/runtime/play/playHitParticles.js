/**
 * Play / player bullet-hit particles.
 * A surface with no hit particle uses Spark Burst, Dust Puff, and Debris Chips together.
 * An NPC with no hit particle uses Blood Spray from the enemy material.
 * `none` leaves the hit without particles. A named particle system replaces the default set.
 */
import * as THREE from 'three';
import { createParticleEmitterVisual } from '../particles/createParticleEmitterVisual.js';
import {
  resolveHitParticleAssetIds,
  resolveNpcHitParticleAssetIds,
} from '../../materials/hitParticleDefaults.js';
import { resolvePlayHitMaterial } from './hitMaterial.js';

export const MAX_HIT_PARTICLE_BURSTS = 24;

const UP = new THREE.Vector3(0, 1, 0);

export function hitParticleOrientation(normal) {
  const n = new THREE.Vector3(
    Number(normal?.x) || 0,
    Number(normal?.y) || 0,
    Number(normal?.z) || 0,
  );
  if (n.lengthSq() < 1e-8) n.copy(UP);
  n.normalize();
  return new THREE.Quaternion().setFromUnitVectors(UP, n);
}

export function hitParticleLifetimeSeconds(def) {
  let max = 0;
  for (const emitter of def?.emitters || []) {
    const duration = Number(emitter?.duration) || 0;
    const life = Number(emitter?.lifetimeMax) || 0;
    max = Math.max(max, duration + life);
  }
  return Math.max(0.18, max + 0.06);
}

/**
 * @param {{
 *   world: object,
 *   sceneView: object,
 *   getMaterialDefinition?: (id: string) => Promise<object|null>|object|null,
 *   getParticleDefinition?: (id: string) => Promise<object|null>|object|null,
 *   getTextureUrl?: (id: string) => string|null,
 *   createVisual?: typeof createParticleEmitterVisual,
 * }} options
 */
export function createPlayHitParticles({
  world,
  sceneView,
  getMaterialDefinition = null,
  getParticleDefinition = null,
  getTextureUrl = null,
  createVisual = createParticleEmitterVisual,
} = {}) {
  const live = [];
  let disposed = false;

  function disposeBurst(entry) {
    if (!entry) return;
    if (entry.timer) {
      clearTimeout(entry.timer);
      entry.timer = 0;
    }
    try { entry.root?.parent?.remove(entry.root); } catch { /* ignore */ }
    try { entry.visual?.dispose?.(); } catch { /* ignore */ }
  }

  function prune() {
    const now = Date.now();
    for (let i = live.length - 1; i >= 0; i -= 1) {
      if (live[i].expiresAt > now) continue;
      disposeBurst(live[i]);
      live.splice(i, 1);
    }
    while (live.length > MAX_HIT_PARTICLE_BURSTS) {
      disposeBurst(live.shift());
    }
  }

  async function loadMaterial(id) {
    if (!id || typeof getMaterialDefinition !== 'function') return null;
    try {
      return await getMaterialDefinition(id);
    } catch {
      return null;
    }
  }

  async function loadParticle(id) {
    if (!id || typeof getParticleDefinition !== 'function') return null;
    try {
      return await getParticleDefinition(id);
    } catch {
      return null;
    }
  }

  return {
    async spawn(hit) {
      if (disposed || !hit) return false;
      prune();
      const resolved = resolvePlayHitMaterial(world, hit);
      if (!resolved?.actor) return false;
      const surfaceDef = resolved.materialId ? await loadMaterial(resolved.materialId) : null;
      const ids = resolved.actor.getComponent?.('NpcCharacter')
        ? resolveNpcHitParticleAssetIds(surfaceDef)
        : resolveHitParticleAssetIds(surfaceDef);
      if (!ids.length) return false;

      const scene = sceneView?.scene;
      if (!scene) return false;
      const qualityId = sceneView?.renderQualityId || sceneView?._renderQualityId || undefined;
      const point = hit.point || {};
      const orient = hitParticleOrientation(hit.normal);
      let spawned = 0;

      for (const id of ids) {
        const def = await loadParticle(id);
        if (!def || disposed) continue;
        let visual;
        try {
          visual = await createVisual(def, {
            resolveTextureUrl: (texId) => getTextureUrl?.(texId) || null,
            qualityId,
            editMode: false,
          });
        } catch {
          continue;
        }
        if (disposed) {
          visual?.dispose?.();
          continue;
        }
        const root = visual?.root;
        if (!root) {
          visual?.dispose?.();
          continue;
        }
        root.position.set(
          Number(point.x) || 0,
          Number(point.y) || 0,
          Number(point.z) || 0,
        );
        root.quaternion.copy(orient);
        root.userData.bbHitParticle = true;
        root.userData.pickable = false;
        root.userData.editorOnly = true;
        scene.add(root);
        // The visual seeds its first burst at create time, while the root is still
        // at the origin. Restart after the hit pose so world-space sparks leave the impact.
        visual.restart?.();
        const lifeMs = Math.round(hitParticleLifetimeSeconds(def) * 1000);
        const entry = {
          root,
          visual,
          expiresAt: Date.now() + lifeMs,
          timer: 0,
        };
        entry.timer = setTimeout(() => {
          const index = live.indexOf(entry);
          if (index >= 0) live.splice(index, 1);
          disposeBurst(entry);
        }, lifeMs);
        live.push(entry);
        spawned += 1;
      }
      prune();
      return spawned > 0;
    },

    list() {
      prune();
      return live.map((entry) => entry.root);
    },

    dispose() {
      disposed = true;
      while (live.length) disposeBurst(live.pop());
    },
  };
}
