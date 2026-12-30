/**
 * Level-like select + transform gizmo editing inside an owned-map viewport's SceneView.
 * W/E/R / Tab modes are shared through EditorContext (see useOwnedMapHotkeys.js);
 * this module syncs those modes onto that SceneView and handles LMB pick / gizmo drag there.
 */
import * as THREE from 'three';
import { getBrushSnapSize, snapMovedAxis } from '../gridSnap.js';
import { isAdditiveSelectEvent } from '../viewport/selectionModifiers.js';
import { filterGizmoAxisForOrtho } from '../viewport/viewportRuntimeBridge.js';
import { focusCameraOnBox } from '../viewport/viewportCameras.js';

/**
 * Push Select-tool gizmo options onto a Preview SceneView (same fields as Level).
 * Transform mode is applied last: SceneView.setPivotEditMode always forces the
 * gizmo to move (even when turning pivot off), which would wipe rotate/scale.
 */
export function syncOwnedMapGizmo(view, {
  transformMode,
  gizmoSpace,
  pivotEditMode,
} = {}) {
  if (!view) return;
  if (gizmoSpace != null) view.setGizmoSpace?.(gizmoSpace);
  if (pivotEditMode != null) view.setPivotEditMode?.(pivotEditMode);
  // Brushes default to face-resize handles, which owned maps do not edit, so scale uses the axis gizmo.
  view.setScaleHandleStyle?.('gizmo');
  if (transformMode != null) view.setTransformMode?.(transformMode);
}

/** Refresh Preview Three.js groups from live world data (during gizmo drag, revision does not bump). */
export function refreshOwnedMapActors(view, world, actorIds) {
  if (!view || !world) return;
  const ids = Array.isArray(actorIds) ? actorIds : [];
  for (const id of ids) {
    const actor = world.getActor(id);
    if (actor) view.updateActorTransform?.(actor);
  }
  view.setSelection?.(ids, world);
}

function worldStartPosFromEntry(entry, actor) {
  if (entry?.group) {
    const p = new THREE.Vector3();
    entry.group.getWorldPosition(p);
    return { x: p.x * 100, y: p.y * 100, z: p.z * 100 };
  }
  return { ...actor.transform.position };
}

/**
 * Start a move / rotate / scale gizmo drag on the Preview SceneView.
 * @returns {boolean} true when the press was consumed
 */
export function beginOwnedMapGizmoDrag(e, {
  world,
  sceneView,
  camera,
  nx,
  ny,
  selectedActorIds,
  cameraMode,
  duplicateSelected,
  setStatus,
  dragRef,
  orbitControls,
}) {
  if (!sceneView?.gizmo || !world || !selectedActorIds?.length) return false;
  let gizmoHit = sceneView.pickGizmo?.(nx, ny, camera) || null;
  if (gizmoHit && gizmoHit.kind === 'move') {
    const axisOk = filterGizmoAxisForOrtho(cameraMode || 'perspective', gizmoHit.axis);
    if (!axisOk) gizmoHit = null;
  }
  if (!gizmoHit) return false;

  const raycaster = sceneView.getRaycaster(nx, ny, camera);
  sceneView.gizmo.beginDrag(gizmoHit, raycaster.ray);

  const altDuplicateKind = gizmoHit.kind === 'move'
    || gizmoHit.kind === 'rotate'
    || gizmoHit.kind === 'scale';
  let transformIds = selectedActorIds;
  if (altDuplicateKind && e.altKey) {
    const copyIds = duplicateSelected?.({
      offset: { x: 0, y: 0, z: 0 },
      label: 'Duplicate (Alt-drag)',
    }) || [];
    if (!copyIds.length) {
      sceneView.gizmo.endDrag?.();
      return true;
    }
    transformIds = copyIds;
    setStatus?.(`Duplicated ${copyIds.length} · dragging copies`);
  }

  if (gizmoHit.kind === 'move') {
    const beforeStates = transformIds.map((id) => {
      const actor = world.getActor(id);
      if (!actor) return null;
      const entry = sceneView._actorMeshes?.get(id);
      return {
        actorId: id,
        before: actor.transform.toJSON(),
        startPos: worldStartPosFromEntry(entry, actor),
        snapSize: getBrushSnapSize(actor),
      };
    }).filter(Boolean);
    if (!beforeStates.length) {
      sceneView.gizmo.endDrag?.();
      return true;
    }
    dragRef.current = {
      type: 'move',
      axis: gizmoHit.axis,
      beforeStates,
      duplicated: Boolean(e.altKey),
      camera,
    };
  } else if (gizmoHit.kind === 'rotate') {
    const beforeStates = transformIds.map((id) => {
      const actor = world.getActor(id);
      if (!actor) return null;
      return {
        actorId: id,
        before: actor.transform.toJSON(),
        startRot: { ...actor.transform.rotation },
      };
    }).filter(Boolean);
    if (!beforeStates.length) {
      sceneView.gizmo.endDrag?.();
      return true;
    }
    dragRef.current = {
      type: 'rotate',
      axis: gizmoHit.axis,
      beforeStates,
      duplicated: Boolean(e.altKey),
      camera,
    };
  } else if (gizmoHit.kind === 'scale') {
    const beforeStates = transformIds.map((id) => {
      const actor = world.getActor(id);
      if (!actor) return null;
      return {
        actorId: id,
        before: actor.transform.toJSON(),
        startScale: { ...actor.transform.scale },
      };
    }).filter(Boolean);
    if (!beforeStates.length) {
      sceneView.gizmo.endDrag?.();
      return true;
    }
    dragRef.current = {
      type: 'scale',
      axis: gizmoHit.axis,
      beforeStates,
      duplicated: Boolean(e.altKey),
      camera,
    };
  } else {
    // Face-resize / other gizmo kinds: not supported on owned maps.
    sceneView.gizmo.endDrag?.();
    return false;
  }

  if (orbitControls) orbitControls.enabled = false;
  try {
    e.currentTarget?.setPointerCapture?.(e.pointerId);
  } catch {
    /* ignore */
  }
  return true;
}

/**
 * Live preview while dragging an owned-map gizmo.
 */
export function moveOwnedMapGizmoDrag(e, {
  world,
  sceneView,
  camera,
  nx,
  ny,
  drag,
  gridSize,
  gridSnap,
  gizmoSpace,
  rotationSnapDegrees,
  scaleSnapIncrement,
  previewActorPositions,
  previewActorLocalTransforms,
  selectedActorIds,
}) {
  if (!drag || !sceneView || !world) return;
  const cam = drag.camera || camera || sceneView.camera;
  const raycaster = sceneView.getRaycaster(nx, ny, cam);
  const sample = sceneView.gizmo?.sampleDrag?.(raycaster.ray);
  if (!sample) return;

  if (drag.type === 'move') {
    const altFine = e.altKey && !drag.duplicated;
    const freeMove = !gridSnap && !altFine && !drag.duplicated;
    const snapStep = altFine ? 1 : gridSize;
    const delta = sample.deltaEditor;
    const dir = sample.dir
      ? { x: sample.dir[0], y: sample.dir[1], z: sample.dir[2] }
      : null;
    const updates = drag.beforeStates.map((s) => {
      const position = { ...s.startPos };
      if (dir && gizmoSpace === 'local') {
        let scalar = delta;
        if (!freeMove) scalar = Math.round(scalar / snapStep) * snapStep;
        position.x = s.startPos.x + dir.x * scalar;
        position.y = s.startPos.y + dir.y * scalar;
        position.z = s.startPos.z + dir.z * scalar;
      } else {
        const sizeAlong = s.snapSize?.[drag.axis] ?? null;
        if (freeMove) {
          position[drag.axis] = s.startPos[drag.axis] + delta;
        } else {
          position[drag.axis] = snapMovedAxis({
            startValue: s.startPos[drag.axis],
            delta,
            gridSize: snapStep,
            sizeAlongAxis: sizeAlong,
          });
        }
      }
      return { actorId: s.actorId, position };
    });
    previewActorPositions?.(updates);
    refreshOwnedMapActors(sceneView, world, selectedActorIds);
    return;
  }

  if (drag.type === 'rotate') {
    if (sample.deltaDegrees == null) return;
    const raw = sample.deltaDegrees;
    const rotStep = rotationSnapDegrees ?? 5;
    const altFree = e.altKey && !drag.duplicated;
    const useRotSnap = (gridSnap || drag.duplicated) && !altFree;
    const snapDeg = useRotSnap ? Math.round(raw / rotStep) * rotStep : raw;
    const updates = drag.beforeStates.map((s) => {
      const rotation = { ...s.startRot };
      rotation[drag.axis] = s.startRot[drag.axis] + snapDeg;
      return { actorId: s.actorId, rotation };
    });
    previewActorLocalTransforms?.(updates);
    refreshOwnedMapActors(sceneView, world, selectedActorIds);
    return;
  }

  if (drag.type === 'scale') {
    if (sample.deltaEditor == null) return;
    const factor = sample.deltaEditor / 100;
    const scaleStep = scaleSnapIncrement ?? 0.1;
    const altFree = e.altKey && !drag.duplicated;
    const useScaleSnap = (gridSnap || drag.duplicated) && !altFree && scaleStep > 0;
    const uniform = drag.axis === 'xyz';
    const axes = uniform ? ['x', 'y', 'z'] : [drag.axis];
    const updates = drag.beforeStates.map((s) => {
      const scale = { ...s.startScale };
      for (const axis of axes) {
        let next = s.startScale[axis] + factor;
        if (useScaleSnap) next = Math.round(next / scaleStep) * scaleStep;
        scale[axis] = Math.max(0.01, next);
      }
      return { actorId: s.actorId, scale };
    });
    previewActorLocalTransforms?.(updates);
    refreshOwnedMapActors(sceneView, world, selectedActorIds);
  }
}

/**
 * Commit an owned-map gizmo drag.
 */
export function endOwnedMapGizmoDrag({
  world,
  sceneView,
  drag,
  commitTransforms,
  orbitControls,
  mode,
}) {
  if (!drag) return;
  sceneView?.gizmo?.endDrag?.();
  if (drag.type === 'move' || drag.type === 'rotate' || drag.type === 'scale') {
    const label = drag.type === 'move' ? 'Move' : drag.type === 'rotate' ? 'Rotate' : 'Scale';
    const changes = (drag.beforeStates || []).map((s) => {
      const actor = world?.getActor?.(s.actorId);
      return {
        actorId: s.actorId,
        before: s.before,
        after: actor ? actor.transform.toJSON() : s.before,
      };
    });
    commitTransforms?.(changes, label);
  }
  if (orbitControls && mode === 'edit') orbitControls.enabled = true;
}

/**
 * LMB pick on empty preview canvas (after gizmo miss): select actor under cursor.
 * @returns {boolean} true when an actor was selected
 */
export function pickOwnedMapActor(e, {
  sceneView,
  camera,
  nx,
  ny,
  selectActor,
}) {
  if (!sceneView?.pickActorId) return false;
  const actorId = sceneView.pickActorId(nx, ny, camera, { preferWorldSolid: e.altKey });
  if (!actorId) {
    if (!isAdditiveSelectEvent(e)) selectActor?.(null);
    return false;
  }
  selectActor?.(actorId, { additive: isAdditiveSelectEvent(e) });
  return true;
}

/** Owned-map F / prefab framing can sit closer than the Level editor's 2 m floor. */
const OWNED_MAP_FOCUS_MIN_DISTANCE_M = 0.25;

/** Frame the selected actors in the active pane camera. */
export function focusOwnedMapCamera(view, camera, controls, selectedActorIds) {
  if (!view || !camera || !controls || !selectedActorIds?.length) return false;
  const box = new THREE.Box3();
  for (const id of selectedActorIds) {
    const group = view._actorMeshes?.get(id)?.group;
    if (group) box.expandByObject(group);
  }
  if (box.isEmpty()) return false;
  const framed = focusCameraOnBox(camera, box, 1.25, OWNED_MAP_FOCUS_MIN_DISTANCE_M);
  controls.target.copy(framed.target);
  controls.update();
  return true;
}

/** Frame every actor mesh currently in the owned-map SceneView. */
export function frameOwnedMapActors(view, camera, controls) {
  if (!view?._actorMeshes?.size) return false;
  return focusOwnedMapCamera(view, camera, controls, [...view._actorMeshes.keys()]);
}
