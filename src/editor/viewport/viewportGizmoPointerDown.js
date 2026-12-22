import * as THREE from 'three';
import { snapshotPivotState } from '../../core/contentOffset.js';
import { actorSupportsPivotEdit } from '../../rules/pivotEdit.js';
import { getBrushSnapSize } from '../gridSnap.js';
import { getWorldTransform } from '../../core/hierarchy.js';
import { filterGizmoAxisForOrtho } from './viewportRuntimeBridge.js';

/**
 * Left-button press on a transform gizmo handle (move / rotate / scale / resize, including pivot edit and
 * Alt-drag duplicate): captures the "before" state and starts the drag. Pointer-move previews it and
 * pointer-up commits it.
 *
 * Moved out of Viewport.jsx's onPointerDown unchanged. `ctx` carries the live editor state and callbacks;
 * `pick` carries the pointer position already resolved for this press.
 *
 * @param {React.PointerEvent} e
 * @param {object} ctx editor state, refs and callbacks from Viewport
 * @param {{nx:number, ny:number, cam:object, sceneView:object}} pick
 * @returns {boolean} true when a gizmo handle consumed the press; false to let other tools handle it
 */
export function handleGizmoPointerDown(e, ctx, pick) {
  const {
    world,
    runtimeRef,
    orbitRef,
    dragRef,
    selectedActorIds,
    pivotEditMode,
    activePaneCameraMode,
    duplicateSelected,
    setStatus,
  } = ctx;
  const { nx, ny, cam, sceneView } = pick;

  let gizmoHit = sceneView.pickGizmo(nx, ny, cam);
  // Ortho axis lock is for Move only (stay in the view plane). Scale / face-resize /
  // rotate keep all handles live — otherwise Top/Front show Y (or depth) handles that
  // look clickable but do nothing, which feels like Scale is broken.
  if (
    gizmoHit
    && selectedActorIds.length > 0
    && gizmoHit.kind === 'move'
  ) {
    const axisOk = filterGizmoAxisForOrtho(activePaneCameraMode(), gizmoHit.axis);
    if (!axisOk) {
      gizmoHit = null;
    }
  }
  if (gizmoHit && selectedActorIds.length > 0) {
    const raycaster = sceneView.getRaycaster(nx, ny, cam);
    sceneView.gizmo.beginDrag(gizmoHit, raycaster.ray);

    // Unreal-style Alt+drag on move/rotate/scale: duplicate, then transform the copies.
    const altDuplicateKind = gizmoHit.kind === 'move'
      || gizmoHit.kind === 'rotate'
      || gizmoHit.kind === 'scale';
    let transformIds = selectedActorIds;
    if (altDuplicateKind && e.altKey) {
      const copyIds = duplicateSelected({
        offset: { x: 0, y: 0, z: 0 },
        label: 'Duplicate (Alt-drag)',
      }) || [];
      if (!copyIds.length) {
        sceneView.gizmo.endDrag?.();
        return true;
      }
      transformIds = copyIds;
      setStatus(`Duplicated ${copyIds.length} · dragging copies`);
    }

    if (gizmoHit.kind === 'move') {
      if (pivotEditMode) {
        const beforeStates = transformIds.map((id) => {
          const actor = world.getActor(id);
          if (!actor || !actorSupportsPivotEdit(actor)) return null;
          const entry = runtimeRef.current?.sceneView?._actorMeshes?.get(id);
          let startPos;
          if (entry?.group) {
            const p = new THREE.Vector3();
            entry.group.getWorldPosition(p);
            startPos = { x: p.x * 100, y: p.y * 100, z: p.z * 100 };
          } else {
            startPos = { ...actor.transform.position };
          }
          return {
            actorId: id,
            before: snapshotPivotState(actor, world),
            startPos,
          };
        }).filter(Boolean);
        if (!beforeStates.length) {
          sceneView.gizmo.endDrag?.();
          setStatus('Pivot edit: select a mesh, primitive, or brush');
          return true;
        }
        dragRef.current = {
          type: 'pivot',
          axis: gizmoHit.axis,
          beforeStates,
        };
      } else {
        const beforeStates = transformIds.map((id) => {
          const actor = world.getActor(id);
          if (!actor) return null;
          const worldPos = runtimeRef.current
            ? // use hierarchy helper via editor — fall back to local if missing
              (actor.parentId
                ? null
                : { ...actor.transform.position })
            : { ...actor.transform.position };
          // Capture world start via Details helper: compute from runtime scene group
          const entry = runtimeRef.current?.sceneView?._actorMeshes?.get(id);
          let startPos;
          if (entry?.group) {
            const p = new THREE.Vector3();
            entry.group.getWorldPosition(p);
            startPos = { x: p.x * 100, y: p.y * 100, z: p.z * 100 };
          } else {
            startPos = worldPos || { ...actor.transform.position };
          }
          // Brushes: edge snap via AABB size. Props: pivot snap (size null).
          const snapSize = getBrushSnapSize(actor);
          return {
            actorId: id,
            before: actor.transform.toJSON(),
            startPos,
            snapSize,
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
        };
      }
    } else if (gizmoHit.kind === 'resize') {
      const actorId = selectedActorIds[selectedActorIds.length - 1];
      const actor = world.getActor(actorId);
      const brush = actor?.getComponent('Brush');
      if (!actor || !brush) return true;
      if (actor.locked) {
        sceneView.gizmo.endDrag?.();
        setStatus('Cannot scale: actor is locked');
        return true;
      }
      const entry = runtimeRef.current?.sceneView?._actorMeshes?.get(actorId);
      let worldPos = { ...actor.transform.position };
      if (entry?.group) {
        const p = new THREE.Vector3();
        entry.group.getWorldPosition(p);
        worldPos = { x: p.x * 100, y: p.y * 100, z: p.z * 100 };
      }
      dragRef.current = {
        type: 'resize',
        actorId,
        axis: gizmoHit.axis,
        sign: gizmoHit.sign,
        beforeLocal: {
          size: { ...brush.size },
          transform: actor.transform.toJSON(),
        },
        before: {
          size: { ...brush.size },
          position: worldPos,
        },
      };
    } else if (gizmoHit.kind === 'rotate') {
      const beforeStates = transformIds.map((id) => {
        const actor = world.getActor(id);
        if (!actor) return null;
        return {
          actorId: id,
          before: actor.transform.toJSON(),
          startRot: { ...actor.transform.rotation },
          startWorld: sceneView._snapHelperPivot ? getWorldTransform(actor, world) : null,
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
        snapPivot: sceneView._snapHelperPivot ? { ...sceneView._snapHelperPivot } : null,
      };
    } else if (gizmoHit.kind === 'scale') {
      const beforeStates = transformIds.map((id) => {
        const actor = world.getActor(id);
        if (!actor) return null;
        return {
          actorId: id,
          before: actor.transform.toJSON(),
          startScale: { ...actor.transform.scale },
          startWorld: sceneView._snapHelperPivot ? getWorldTransform(actor, world) : null,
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
        snapPivot: sceneView._snapHelperPivot ? { ...sceneView._snapHelperPivot } : null,
      };
    }

    if (orbitRef.current) orbitRef.current.enabled = false;
    e.currentTarget.setPointerCapture(e.pointerId);
    return true;
  }
  return false;
}
