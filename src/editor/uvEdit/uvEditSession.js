/**
 * UV edit mode session logic (no React). A session is one UV gesture: a mouse drag or an arrow press.
 *
 *   prepareUvEdit   read the face under the cursor and the layer being edited
 *   dragUvSession   mouse position -> new layer (live, nothing recorded)
 *   nudgeUvSession  arrow key -> new layer
 *   collectUvEntries  before / after snapshots for ONE undo command
 *   restoreUvSession  put everything back (Escape during a drag)
 *
 * Face target edits `faceUVs[surfaceId]` of one actor; Object target edits the actor-level `uv` of every
 * selected actor (the picked face only supplies the pivot and the mouse mapping).
 */

import {
  cloneFaceUVs,
  getStructuralComponent,
  getSurfaceUvOverrideOrDefault,
  patchFaceUv,
} from '../../geometry/surfaces.js';
import { normalizeActorUv } from '../../geometry/uvMapping.js';
import {
  buildEditBasis,
  dragLayer,
  intersectRayWithFrame,
  nudgeLayer,
  nudgeSteps,
  planeCoords,
  roundLayer,
} from '../../rules/uvEditOps.js';
import { applyUvSurfaceComponentPatch } from '../history/componentPropertyCommands.js';

/** Camera position and screen axes in world space (read from the camera's world matrix). */
export function cameraAxes(camera) {
  camera?.updateMatrixWorld?.();
  const e = camera?.matrixWorld?.elements;
  if (!e) return { pos: [0, 0, 0], right: [1, 0, 0], up: [0, 1, 0] };
  return { pos: [e[12], e[13], e[14]], right: [e[0], e[1], e[2]], up: [e[4], e[5], e[6]] };
}

export function snapshotUv(comp) {
  return { uv: normalizeActorUv(comp.uv), faceUVs: cloneFaceUVs(comp.faceUVs) };
}

/**
 * @param {{ world: object, sceneView: object, target: 'face'|'object', actorIds: string[],
 *           primaryId?: string|null, surfaceId?: string|null, nearPoint?: number[]|null, camera: object }} args
 * @returns {{ ok: false, reason: string } | { ok: true, session: object }}
 */
export function prepareUvEdit({
  world, sceneView, target, actorIds, primaryId = null, surfaceId = null, nearPoint = null, camera,
}) {
  const ids = (actorIds || []).filter((id) => getStructuralComponent(world?.getActor(id)));
  if (!ids.length) {
    return { ok: false, reason: 'UV edit works on brushes, ramps, stairs, columns, arches and curved walls.' };
  }
  const primary = ids.includes(primaryId) ? primaryId : ids[ids.length - 1];
  const sid = primary === primaryId ? surfaceId : null;
  if (target === 'face' && !sid) return { ok: false, reason: 'UV Face: click a face first.' };

  const cam = cameraAxes(camera);
  const frame = sceneView?.getUvEditFrame?.(primary, sid, nearPoint, cam.pos);
  if (!frame) return { ok: false, reason: 'This face has no readable UVs.' };

  const comp = getStructuralComponent(world.getActor(primary));
  const basis = buildEditBasis({
    frame,
    target,
    actorUv: comp.uv,
    faceUv: getSurfaceUvOverrideOrDefault(comp, frame.surfaceId),
  });
  if (!basis) return { ok: false, reason: 'This face has no readable UVs.' };

  const editIds = target === 'face' ? [primary] : ids;
  return {
    ok: true,
    session: {
      target,
      primaryId: primary,
      surfaceId: frame.surfaceId,
      frame,
      basis,
      camera: cam,
      startPlane: nearPoint ? planeCoords(frame, nearPoint) : null,
      starts: editIds.map((actorId) => ({
        actorId,
        before: snapshotUv(getStructuralComponent(world.getActor(actorId))),
      })),
    },
  };
}

/** Write the primary actor's new layer; other selected actors (Object target) get the same change. */
export function applyUvLayer(session, world, layer) {
  const base = session.basis.layer;
  for (const start of session.starts) {
    const comp = getStructuralComponent(world.getActor(start.actorId));
    if (!comp) continue;
    if (session.target === 'face') {
      patchFaceUv(comp, session.surfaceId, layer);
    } else if (start.actorId === session.primaryId) {
      comp.uv = { scale: { ...layer.scale }, offset: { ...layer.offset }, rotation: layer.rotation };
    } else {
      const s = start.before.uv;
      comp.uv = roundLayer({
        scale: {
          x: s.scale.x + (layer.scale.x - base.scale.x),
          y: s.scale.y + (layer.scale.y - base.scale.y),
        },
        offset: {
          x: s.offset.x + (layer.offset.x - base.offset.x),
          y: s.offset.y + (layer.offset.y - base.offset.y),
        },
        rotation: s.rotation + (layer.rotation - base.rotation),
      });
    }
  }
}

/** Rebuild the changed actors' meshes so the drag shows on screen. */
export function refreshUvSession(session, world, sceneView) {
  const actors = session.starts.map((s) => world.getActor(s.actorId));
  sceneView?.refreshUvActors?.(actors, world);
}

/**
 * Mouse drag step. `ray` is `{ origin: number[], dir: number[] }` in world metres.
 * @param {{ gridSize: number, gridSnap: boolean, rotationSnapDegrees: number, scaleSnapIncrement: number }} settings
 * @returns {boolean} true when the pointer hit the face plane and the layer was updated
 */
export function dragUvSession(session, world, sceneView, { ray, mode, settings, free = false, axis = null }) {
  if (!session.startPlane) return false;
  const hit = intersectRayWithFrame(session.frame, ray.origin, ray.dir);
  if (!hit) return false;
  const layer = dragLayer(session.basis, mode, {
    start: session.startPlane,
    current: planeCoords(session.frame, hit),
    snap: Boolean(settings.gridSnap) && !free,
    grid: settings.gridSize,
    rotationStep: settings.rotationSnapDegrees,
    scaleStep: settings.scaleSnapIncrement,
    axis,
  });
  applyUvLayer(session, world, layer);
  refreshUvSession(session, world, sceneView);
  return true;
}

/** One arrow press (Shift = a tenth of the step). */
export function nudgeUvSession(session, world, sceneView, { key, mode, settings, fine = false }) {
  const steps = nudgeSteps({
    gridSize: settings.gridSize,
    snap: Boolean(settings.gridSnap),
    rotationStep: settings.rotationSnapDegrees,
    scaleStep: settings.scaleSnapIncrement,
  }, fine);
  const layer = nudgeLayer(session.basis, session.frame, session.camera, mode, key, steps);
  applyUvLayer(session, world, layer);
  refreshUvSession(session, world, sceneView);
}

/** Before / after snapshots of every actor the gesture actually changed. */
export function collectUvEntries(session, world) {
  const entries = [];
  for (const start of session.starts) {
    const comp = getStructuralComponent(world.getActor(start.actorId));
    if (!comp) continue;
    const after = snapshotUv(comp);
    if (JSON.stringify(after) === JSON.stringify(start.before)) continue;
    entries.push({ actorId: start.actorId, before: start.before, after });
  }
  return entries;
}

/** Undo the live preview (Escape during a drag). */
export function restoreUvSession(session, world, sceneView) {
  for (const start of session.starts) {
    const comp = getStructuralComponent(world.getActor(start.actorId));
    if (comp) applyUvSurfaceComponentPatch(comp, structuredClone(start.before));
  }
  refreshUvSession(session, world, sceneView);
}

const MODE_LABEL = { move: 'scroll', rotate: 'rotate', scale: 'scale' };

export function uvEditLabel(target, mode) {
  return `${target === 'object' ? 'Object' : 'Face'} UV ${MODE_LABEL[mode] || 'edit'}`;
}
