/**
 * Play / player material sounds: footsteps, prop bumps, shot impacts, ragdoll body hits.
 * Empty material slots stay silent. Walking into architecture stays silent.
 * Props do not move, so crate-versus-crate hits are not reported.
 */
import { resolvePlayHitMaterial } from './hitMaterial.js';

export const FOOTSTEP_STRIDE_SEC = 0.42;
export const FOOTSTEP_MOVE_SPEED = 0.35;
export const HIT_DEBOUNCE_SEC = 0.28;
export const WALL_NORMAL_Y = 0.55;
export const BODY_HIT_SPEED = 1.1;

export const MATERIAL_SOUND_FIELD = Object.freeze({
  footstep: 'footstepSoundId',
  bodyHit: 'bodyHitSoundId',
  objectHit: 'objectHitSoundId',
  wall: 'wallSoundId',
});

/** Choose a player contact sound. Architecture walls stay silent; props use Object hit. */
export function choosePlayerContactSound({ prop = false, normalY = 1, groundSupport = false } = {}) {
  const ny = Number(normalY);
  const vertical = Number.isFinite(ny) ? Math.abs(ny) < WALL_NORMAL_Y : false;
  if (prop) {
    if (groundSupport && !vertical) return null;
    return 'objectHit';
  }
  return null;
}

/** Bullet impact: props use Object hit; walls, floors, and other architecture use Wall. */
export function chooseBulletImpactSound({ prop = false } = {}) {
  return prop ? 'objectHit' : 'wall';
}

function soundIdFromDefinition(def, event) {
  const field = MATERIAL_SOUND_FIELD[event];
  if (!field || !def) return null;
  const id = def[field];
  return typeof id === 'string' && id.trim() ? id.trim() : null;
}

function collectWorldMaterialIds(world) {
  const ids = new Set();
  for (const actor of world?.actors || []) {
    const structural = actor.getComponent?.('Brush')
      || actor.getComponent?.('ConvexBrush')
      || actor.getComponent?.('Ramp')
      || actor.getComponent?.('Stair')
      || actor.getComponent?.('Column')
      || actor.getComponent?.('Arch')
      || actor.getComponent?.('CurvedWall');
    if (structural?.materialId) ids.add(structural.materialId);
    if (structural?.faceMaterials) {
      for (const id of Object.values(structural.faceMaterials)) {
        if (id) ids.add(id);
      }
    }
    const primitive = actor.getComponent?.('PrimitiveMesh');
    if (primitive?.materialId) ids.add(primitive.materialId);
    const piece = actor.getComponent?.('ModularPiece');
    if (piece?.materialId) ids.add(piece.materialId);
    const mesh = actor.getComponent?.('StaticMesh');
    if (mesh?.materialOverrides) {
      for (const id of Object.values(mesh.materialOverrides)) {
        if (id) ids.add(id);
      }
    }
  }
  return ids;
}

/**
 * @param {{
 *   world: object,
 *   physics: object,
 *   audio: { play: (id: string) => void },
 *   getMaterialDefinition?: (id: string) => Promise<object|null>|object|null,
 * }} options
 */
export function createMaterialGameplaySounds({
  world,
  physics,
  audio,
  getMaterialDefinition = null,
} = {}) {
  const cache = new Map();
  const pending = new Set();
  let strideAccum = 0;
  let disposed = false;
  const lastHitAt = new Map();
  let nowSec = 0;

  function requestMaterial(id) {
    if (!id) return null;
    if (cache.has(id)) return cache.get(id);
    if (pending.has(id) || typeof getMaterialDefinition !== 'function') return null;
    let result = null;
    try {
      result = getMaterialDefinition(id);
    } catch {
      return null;
    }
    if (result && typeof result.then === 'function') {
      pending.add(id);
      result
        .then((def) => {
          if (def) cache.set(id, def);
        })
        .catch(() => {})
        .finally(() => pending.delete(id));
      return null;
    }
    if (result) cache.set(id, result);
    return result || null;
  }

  function playEvent(materialId, event) {
    const def = requestMaterial(materialId);
    const soundId = soundIdFromDefinition(def, event);
    if (!soundId) return false;
    audio?.play?.(soundId);
    return true;
  }

  function debounceKey(event, actorId) {
    return `${event}:${actorId || '_'}`;
  }

  function canPlayHit(event, actorId) {
    const key = debounceKey(event, actorId);
    const prev = lastHitAt.get(key);
    if (prev != null && nowSec - prev < HIT_DEBOUNCE_SEC) return false;
    lastHitAt.set(key, nowSec);
    return true;
  }

  if (typeof getMaterialDefinition === 'function') {
    for (const id of collectWorldMaterialIds(world)) requestMaterial(id);
  }

  return {
    playBulletHit(hit) {
      if (disposed) return false;
      const resolved = resolvePlayHitMaterial(world, hit);
      if (!resolved?.materialId) return false;
      const event = chooseBulletImpactSound({ prop: resolved.prop });
      if (!canPlayHit(event, resolved.actor?.id)) return false;
      return playEvent(resolved.materialId, event);
    },

    playBodyHit(hit) {
      if (disposed) return false;
      const speed = Number(hit?.speed);
      if (Number.isFinite(speed) && speed < BODY_HIT_SPEED) return false;
      const actor = hit?.actor
        || world?.actors?.find?.((a) => a.id === hit?.actorId)
        || null;
      const resolved = resolvePlayHitMaterial(world, { ...hit, actor });
      if (!resolved?.materialId) return false;
      if (!canPlayHit('bodyHit', resolved.actor?.id)) return false;
      return playEvent(resolved.materialId, 'bodyHit');
    },

    update(dt) {
      if (disposed || !physics) return;
      nowSec += Math.max(0, Number(dt) || 0);

      const grounded = Boolean(physics.isPlayerGrounded?.());
      const vel = physics.playerBody?.linvel?.() || { x: 0, z: 0 };
      const speed = Math.hypot(Number(vel.x) || 0, Number(vel.z) || 0);
      if (!grounded || speed < FOOTSTEP_MOVE_SPEED) {
        strideAccum = 0;
      } else {
        strideAccum += Math.max(0, Number(dt) || 0);
        if (strideAccum >= FOOTSTEP_STRIDE_SEC) {
          strideAccum = 0;
          const ground = physics.getPlayerGroundHit?.();
          const resolved = resolvePlayHitMaterial(world, ground);
          if (resolved?.materialId) playEvent(resolved.materialId, 'footstep');
        }
      }

      const ground = grounded ? physics.getPlayerGroundHit?.() : null;
      const groundHandle = ground?.collider?.handle;
      const contacts = physics.getPlayerContacts?.() || [];
      for (const contact of contacts) {
        const resolved = resolvePlayHitMaterial(world, contact);
        if (!resolved) continue;
        const groundSupport = Boolean(
          grounded
          && groundHandle != null
          && contact.collider?.handle === groundHandle,
        );
        const event = choosePlayerContactSound({
          prop: resolved.prop,
          normalY: contact.normal?.y,
          groundSupport,
        });
        if (!event) continue;
        if (!canPlayHit(event, resolved.actor?.id)) continue;
        if (resolved.materialId) playEvent(resolved.materialId, event);
      }
    },

    dispose() {
      disposed = true;
      cache.clear();
      pending.clear();
      lastHitAt.clear();
    },
  };
}
