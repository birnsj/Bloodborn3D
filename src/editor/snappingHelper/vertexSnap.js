/**
 * Vertex-to-vertex snap, 2D axis drop, and transform around a temporary pivot.
 * Temporary pivot is editor UI state; this module never writes contentOffset.
 */

import {
  getWorldTransform,
  setWorldTransform,
} from '../../core/hierarchy.js';
import { yawOnlySpawnRotation } from '../../core/spawnFacing.js';
import {
  composeTRS,
  matrixToTransform,
  mat4Multiply,
  transformToMatrix,
} from '../../core/math3d.js';
import { getContentWorldMatrix } from '../../core/contentOffset.js';
import { mat4TransformPoint } from '../../core/math3d.js';
import {
  addVec3,
  lockedAxisForView,
  pointsAlmostEqual,
  subVec3,
  worldDeltaToMeet,
} from '../../geometry/snapVertices.js';

export { lockedAxisForView, worldDeltaToMeet };

/**
 * Recompute the source world point from the actor's current transform.
 * Undo / redo restore the actor; the stored world can otherwise stay at the pre-undo meet point.
 */
export function refreshSnapSourceFromActor(world, source) {
  if (!world || !source?.actorId || !source.local) return source;
  const actor = world.getActor(source.actorId);
  if (!actor) return source;
  const mat = getContentWorldMatrix(actor, world);
  return { ...source, world: mat4TransformPoint(mat, source.local) };
}

function fail(code, message) {
  return { ok: false, code, message, changes: [] };
}

/**
 * @param {object} world
 * @param {string[]} actorIds
 * @param {{x:number,y:number,z:number}} delta
 * @param {(actor: object) => boolean} [isLocked]
 */
export function translateActorsByWorldDelta(world, actorIds, delta, isLocked = () => false) {
  const changes = [];
  if (!world || !delta) return changes;
  for (const id of actorIds || []) {
    const actor = world.getActor(id);
    if (!actor || isLocked(actor)) continue;
    const before = actor.transform.toJSON();
    const current = getWorldTransform(actor, world);
    setWorldTransform(actor, {
      ...current,
      position: addVec3(current.position, delta),
    }, world);
    changes.push({
      actorId: id,
      before,
      after: actor.transform.toJSON(),
    });
  }
  return changes;
}

/**
 * Plan a vertex snap without mutating (caller commits). Applies transforms so `after` is captured,
 * then restores `before` so the command owns the edit.
 *
 * @param {{
 *   world: object,
 *   selectedIds: string[],
 *   source: { actorId: string, world: object, local?: object },
 *   target: { actorId: string, world: object },
 *   twoD?: boolean,
 *   lockedAxis?: string|null,
 *   isLocked?: (actor: object) => boolean,
 * }} args
 */
export function planVertexSnap({
  world,
  selectedIds,
  source,
  target,
  twoD = false,
  lockedAxis = null,
  isLocked = () => false,
}) {
  if (!world) return fail('NO_WORLD', 'No level loaded');
  source = refreshSnapSourceFromActor(world, source);
  if (!source?.world || !target?.world) return fail('MISSING_VERT', 'Pick a source vertex, then a target vertex');
  if (pointsAlmostEqual(source.world, target.world)) {
    return fail('SAME_POINT', 'Source and target vertices are the same point');
  }
  if (!source.actorId || !(selectedIds || []).includes(source.actorId)) {
    return fail('SOURCE_NOT_SELECTED', 'Source vertex must be on a selected actor');
  }
  const sourceActor = world.getActor(source.actorId);
  if (!sourceActor) return fail('MISSING_SOURCE', 'Source actor is missing');
  if (isLocked(sourceActor)) return fail('LOCKED_SOURCE', 'Cannot snap: source actor is locked');
  if ((selectedIds || []).includes(target.actorId)) {
    return fail('TARGET_IN_SELECTION', 'Target vertex must be on another actor');
  }

  const movingIds = (selectedIds || []).filter((id) => {
    const actor = world.getActor(id);
    return actor && !isLocked(actor);
  });
  if (!movingIds.length) return fail('LOCKED_SELECTION', 'Cannot snap: selection is locked');

  const delta = worldDeltaToMeet(source.world, target.world, {
    twoD,
    lockedAxis: lockedAxis || 'y',
  });
  if (!delta) return fail('MISSING_VERT', 'Pick a source vertex, then a target vertex');
  if (Math.abs(delta.x) < 1e-8 && Math.abs(delta.y) < 1e-8 && Math.abs(delta.z) < 1e-8) {
    return fail('NO_CHANGE', 'Vertices already meet on the snap axes');
  }

  const changes = translateActorsByWorldDelta(world, movingIds, delta, isLocked);
  for (const change of changes) {
    const actor = world.getActor(change.actorId);
    if (actor) actor.transform.copyFrom(change.before);
  }
  return { ok: true, delta, changes, nextSourceWorld: addVec3(source.world, delta) };
}

function invertTRSAroundPivot(worldTransform, pivot) {
  const offset = subVec3(worldTransform.position, pivot);
  return { ...worldTransform, position: offset };
}

/**
 * Rotate actors around a world pivot. Used when Snap has a temporary vertex pivot.
 */
export function rotateActorsAroundPivot(world, actorIds, startWorldById, pivot, axis, degrees, isLocked = () => false) {
  const updates = [];
  if (!world || !pivot || !axis) return updates;
  const rot = { x: 0, y: 0, z: 0 };
  rot[axis] = degrees;
  const R = composeTRS({ x: 0, y: 0, z: 0 }, rot, { x: 1, y: 1, z: 1 });
  const toPivot = composeTRS(pivot, { x: 0, y: 0, z: 0 }, { x: 1, y: 1, z: 1 });
  const fromPivot = composeTRS(
    { x: -pivot.x, y: -pivot.y, z: -pivot.z },
    { x: 0, y: 0, z: 0 },
    { x: 1, y: 1, z: 1 },
  );
  const orbit = mat4Multiply(toPivot, mat4Multiply(R, fromPivot));

  for (const id of actorIds || []) {
    const actor = world.getActor(id);
    if (!actor || isLocked(actor)) continue;
    const start = startWorldById.get(id);
    if (!start) continue;
    const next = matrixToTransform(mat4Multiply(orbit, transformToMatrix(start)));
    setWorldTransform(actor, next, world);
    if (actor.getComponent?.('PlayerSpawn')) {
      actor.transform.rotation = yawOnlySpawnRotation(actor.transform.rotation);
    }
    updates.push({ actorId: id, world: next });
  }
  return updates;
}

/**
 * Scale actors around a world pivot (positions orbit; local scale still changes).
 */
export function scaleActorsAroundPivot(world, actorIds, startWorldById, pivot, axisFactors, isLocked = () => false) {
  const updates = [];
  if (!world || !pivot) return updates;
  for (const id of actorIds || []) {
    const actor = world.getActor(id);
    if (!actor || isLocked(actor)) continue;
    const start = startWorldById.get(id);
    if (!start) continue;
    const offset = invertTRSAroundPivot(start, pivot).position;
    const next = {
      position: {
        x: pivot.x + offset.x * (axisFactors.x ?? 1),
        y: pivot.y + offset.y * (axisFactors.y ?? 1),
        z: pivot.z + offset.z * (axisFactors.z ?? 1),
      },
      rotation: { ...start.rotation },
      scale: {
        x: Math.max(0.01, start.scale.x * (axisFactors.sx ?? 1)),
        y: Math.max(0.01, start.scale.y * (axisFactors.sy ?? 1)),
        z: Math.max(0.01, start.scale.z * (axisFactors.sz ?? 1)),
      },
    };
    setWorldTransform(actor, next, world);
    updates.push({ actorId: id, world: next });
  }
  return updates;
}

export function snapStatusPrompt(snapSource) {
  if (!snapSource) {
    return 'Snap: click a vertex on the selection to set a temporary pivot.';
  }
  return 'Snap: click a target vertex to meet · Shift duplicates then snaps · W/E/R transform around the pivot · Esc leaves.';
}
