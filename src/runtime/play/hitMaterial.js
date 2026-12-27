/**
 * Resolve a Play hit (meters, world space) to the actor face material.
 */
import {
  getContentWorldMatrix,
} from '../../core/contentOffset.js';
import {
  mat4Invert,
  mat4TransformDirection,
  mat4TransformPoint,
} from '../../core/math3d.js';
import { toEditorUnits } from '../../core/units.js';
import { actorIsPlayProp, materialIdFromActorHit } from '../../geometry/hitSurface.js';

function normalize3(v) {
  const x = Number(v?.x) || 0;
  const y = Number(v?.y) || 0;
  const z = Number(v?.z) || 0;
  const len = Math.hypot(x, y, z);
  if (!(len > 1e-8)) return { x: 0, y: 1, z: 0 };
  return { x: x / len, y: y / len, z: z / len };
}

/** Convert a meter-space world hit into the actor content frame (editor units). */
export function worldHitToContentLocal(actor, world, pointMeters, normal) {
  const pointEu = {
    x: toEditorUnits(Number(pointMeters?.x) || 0),
    y: toEditorUnits(Number(pointMeters?.y) || 0),
    z: toEditorUnits(Number(pointMeters?.z) || 0),
  };
  if (!actor) {
    return { localPoint: pointEu, localNormal: normalize3(normal) };
  }
  const inv = mat4Invert(getContentWorldMatrix(actor, world));
  return {
    localPoint: mat4TransformPoint(inv, pointEu),
    localNormal: normalize3(mat4TransformDirection(inv, normalize3(normal))),
  };
}

/**
 * @returns {{ actor: object, materialId: string|null, prop: boolean, normal: object, localNormal: object }|null}
 */
export function resolvePlayHitMaterial(world, hit) {
  const actor = hit?.actor;
  if (!actor) return null;
  const local = worldHitToContentLocal(actor, world, hit.point, hit.normal);
  return {
    actor,
    materialId: materialIdFromActorHit(actor, local.localNormal, local.localPoint),
    prop: actorIsPlayProp(actor),
    normal: hit.normal,
    localNormal: local.localNormal,
  };
}
