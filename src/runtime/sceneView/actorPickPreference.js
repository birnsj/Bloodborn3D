/**
 * Choose which world hit should own an actor click.
 *
 * Subtractive maps: default click selects the room **brush** (cutter), never
 * whole-level World Solid — same as clicking a brush on an additive map.
 * When several cutters overlap a wall, the largest volume wins (room over doorway).
 * Alt / preferWorldSolid picks the substrate instead.
 */

import { brushActorWorldAabb } from '../worldSolidFit.js';
import { isSubtractBrush, isWorldSolidActor } from '../../geometry/brushBoolean.js';

/** Depth slack (meters) for treating hits as coplanar. */
export const ACTOR_PICK_SOLID_DEPTH_EPS_M = 0.08;

/** Inset (editor units) along the hit normal into empty space to test room ownership. */
export const SUBTRACT_OWNER_INSET_EU = 2;

function isWorldSolidHit(h) {
  return Boolean(h?.worldSolid || h?.tags?.includes?.('world-solid'));
}

/** Room/doorway subtract fill (not light proxies, not World Solid helpers). */
export function isSubtractCutterHit(h) {
  if (!h?.actorId || h.lightPickProxy) return false;
  if (h.brushOperation === 'subtract') return true;
  return Boolean(h.editorOnly) && !isWorldSolidHit(h);
}

function pointInAabb(p, aabb, pad = 0) {
  if (!p || !aabb?.min || !aabb?.max) return false;
  return p.x >= aabb.min.x - pad && p.x <= aabb.max.x + pad
    && p.y >= aabb.min.y - pad && p.y <= aabb.max.y + pad
    && p.z >= aabb.min.z - pad && p.z <= aabb.max.z + pad;
}

/** Brush volume in editor-unit³ (minimum 1 per axis so flat brushes still rank). */
export function subtractBrushVolumeEu(brush) {
  if (!brush) return 0;
  return Math.max(1, brush.size?.x || 1)
    * Math.max(1, brush.size?.y || 1)
    * Math.max(1, brush.size?.z || 1);
}

function subtractActorVolumeEu(world, actorId) {
  if (!world?.actors?.length || !actorId) return 0;
  const actor = world.actors.find((a) => a?.id === actorId);
  return subtractBrushVolumeEu(actor?.getComponent?.('Brush'));
}

/**
 * Which subtract brush owns the empty space just inside a carved World Solid face.
 * Prefers the **largest** containing volume so room walls pick the room, not a
 * nested doorway/alcove that only slightly overlaps the probe.
 * @param {object} world
 * @param {{ x:number, y:number, z:number }} pointEu hit point (editor units)
 * @param {{ x:number, y:number, z:number }|null} normalWorld unit normal (into empty)
 * @returns {string|null} actor id
 */
export function findSubtractBrushOwningPoint(world, pointEu, normalWorld = null) {
  if (!world?.actors?.length || !pointEu) return null;
  const nx = Number(normalWorld?.x) || 0;
  const ny = Number(normalWorld?.y) || 0;
  const nz = Number(normalWorld?.z) || 0;
  const probe = {
    x: pointEu.x + nx * SUBTRACT_OWNER_INSET_EU,
    y: pointEu.y + ny * SUBTRACT_OWNER_INSET_EU,
    z: pointEu.z + nz * SUBTRACT_OWNER_INSET_EU,
  };

  let bestId = null;
  let bestVolume = -1;
  for (const actor of world.actors) {
    if (isWorldSolidActor(actor)) continue;
    const brush = actor.getComponent?.('Brush');
    if (!brush || !isSubtractBrush(brush)) continue;
    const aabb = brushActorWorldAabb(actor);
    // Pad slightly so coplanar wall hits still count as inside the room brush.
    if (!pointInAabb(probe, aabb, 1) && !pointInAabb(pointEu, aabb, 1)) continue;
    const vol = subtractBrushVolumeEu(brush);
    // Prefer the largest containing room (hall/room over nested doorway).
    if (vol > bestVolume) {
      bestVolume = vol;
      bestId = actor.id;
    }
  }
  return bestId;
}

/**
 * Among cutter hits near the ray front, prefer the largest brush volume when
 * world is available (coarser room pick); otherwise first match.
 */
function preferLargestCutterHit(hits, world, nearFn) {
  const cutters = hits.filter((h) => isSubtractCutterHit(h) && nearFn(h));
  if (!cutters.length) return null;
  if (!world?.actors?.length) return cutters[0];
  let best = cutters[0];
  let bestVol = subtractActorVolumeEu(world, best.actorId);
  for (let i = 1; i < cutters.length; i += 1) {
    const vol = subtractActorVolumeEu(world, cutters[i].actorId);
    if (vol > bestVol) {
      best = cutters[i];
      bestVol = vol;
    }
  }
  return best;
}

/**
 * @param {Array<object>} hits
 * @param {{
 *   preferSubtractCutters?: boolean,
 *   preferWorldSolid?: boolean,
 *   preferEditorHelpers?: boolean,
 *   preferLightProxy?: boolean,
 *   solidDepthEpsM?: number,
 *   world?: object|null,
 * }} [options]
 * @returns {string|null}
 */
export function resolveActorIdFromWorldHits(hits, {
  preferSubtractCutters = true,
  preferWorldSolid = false,
  preferEditorHelpers = false,
  preferLightProxy = true,
  solidDepthEpsM = ACTOR_PICK_SOLID_DEPTH_EPS_M,
  world = null,
} = {}) {
  const list = Array.isArray(hits) ? hits : [];
  if (preferLightProxy) {
    const lightHit = list.find((h) => h?.lightPickProxy && h.actorId);
    if (lightHit) return lightHit.actorId;
  }

  const withActor = list.filter((h) => h?.actorId);
  if (!withActor.length) return null;

  if (preferEditorHelpers) {
    return withActor[0].actorId;
  }

  const nearest = withActor[0];
  const eps = Number.isFinite(solidDepthEpsM) ? Math.max(0, solidDepthEpsM) : ACTOR_PICK_SOLID_DEPTH_EPS_M;
  const near = (h) => (
    Number.isFinite(h.distance)
    && Number.isFinite(nearest.distance)
    && (h.distance - nearest.distance) <= eps
  );

  if (preferWorldSolid) {
    const solid = withActor.find((h) => !h.editorOnly && near(h));
    return (solid || nearest).actorId;
  }

  if (preferSubtractCutters) {
    const cutterNear = preferLargestCutterHit(withActor, world, near);
    if (cutterNear) return cutterNear.actorId;

    if (isWorldSolidHit(nearest)) {
      // First cutter on the ray, then largest among cutters coplanar with it
      // (room over doorway when both fill faces sit on the carved wall).
      const firstCutter = withActor.find((h) => isSubtractCutterHit(h));
      if (firstCutter) {
        const nearFirst = (h) => (
          Number.isFinite(h.distance)
          && Number.isFinite(firstCutter.distance)
          && Math.abs(h.distance - firstCutter.distance) <= eps
        );
        const cutterOnRay = preferLargestCutterHit(withActor, world, nearFirst);
        if (cutterOnRay) return cutterOnRay.actorId;
      }

      // Fill may miss the ray (hidden / coplanar). Own the carved face via room AABB.
      const ownerId = findSubtractBrushOwningPoint(world, nearest.point, nearest.normal);
      if (ownerId) return ownerId;

      // Never select whole-level World Solid on a plain click — Alt is required.
      const other = withActor.find((h) => !isWorldSolidHit(h) && !h.lightPickProxy);
      if (other) return other.actorId;
      return null;
    }
  }

  return nearest.actorId;
}

/**
 * True if the object and every ancestor are visible (Three still raycasts hidden meshes).
 */
export function isPickMeshHierarchyVisible(obj) {
  let cur = obj;
  while (cur) {
    if (cur.visible === false) return false;
    cur = cur.parent;
  }
  return true;
}
