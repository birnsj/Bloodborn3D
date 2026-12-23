import { snapToGrid } from '../../core/units.js';
import { spawnYawDegreesFromRotation } from '../../core/spawnFacing.js';
import { applyActorWorldPivotPosition, restorePivotState } from '../../core/contentOffset.js';
import { snapMovedAxis } from '../gridSnap.js';
import { resizeBrushFace } from '../brushFactory.js';
import { buildMeasureOverlay, panCameraByPixels, pickMeasurePoint } from './measureTool.js';
import { moveUvDrag } from './viewportUvEdit.js';
import { updateSnapHover } from './viewportSnapPointerDown.js';
import { lockedAxisForView } from '../snappingHelper/vertexSnap.js';
import {
  rotateActorsAroundPivot,
  scaleActorsAroundPivot,
} from '../snappingHelper/vertexSnap.js';

/**
 * Pointer-move on the Level Editor viewport canvas: updates the active drag live (marquee box, brush create
 * ghost, pivot, move/rotate/scale gizmo, face move, face resize) and the middle-mouse pan / measure session.
 * Only previews here; pointer-up (viewportPointerUp.js) commits the undoable edit.
 *
 * Moved out of Viewport.jsx unchanged. Viewport builds this fresh on every render and passes the live
 * editor state in `ctx`, so the handler sees the same values it saw as a closure.
 *
 * @param {object} ctx editor state, refs and callbacks from Viewport (see destructuring below)
 * @returns {(e: React.PointerEvent) => void}
 */
export function createViewportPointerMove(ctx) {
  const {
    world,
    gridSize,
    gridSnap,
    gizmoSpace,
    selectedActorIds,
    runtimeRef,
    orbitRef,
    dragRef,
    mmbSessionRef,
    shellSizeRef,
    editorSettingsRef,
    pointerNorm,
    updateCreatePreview,
    setMeasureScreen,
    setMarqueeScreen,
    setStatus,
    previewActorPositions,
    previewActorLocalTransforms,
    previewFaceMove,
    previewBrushGeometry,
    uvEdit,
    tool,
    snapSource,
    snapTwoD,
    activePaneCameraMode,
  } = ctx;

  const onPointerMove = (e) => {
    const mmb = mmbSessionRef.current;
    if (mmb && runtimeRef.current) {
      if (mmb.pointerId != null && e.pointerId !== mmb.pointerId) return;
      const { nx, ny, camera, paneRect } = pointerNorm(e, { activate: false });
      const sceneView = runtimeRef.current.sceneView;
      const cam = mmb.camera || camera || sceneView.camera;
      if (mmb.type === 'pan' && cam && orbitRef.current) {
        const dx = e.clientX - mmb.lastX;
        const dy = e.clientY - mmb.lastY;
        mmb.lastX = e.clientX;
        mmb.lastY = e.clientY;
        if (dx !== 0 || dy !== 0) {
          panCameraByPixels(
            cam,
            orbitRef.current.target,
            dx,
            dy,
            paneRect?.height || shellSizeRef.current.height,
            editorSettingsRef.current?.cameraOrbitPanSpeed,
          );
          cam.updateMatrixWorld?.(true);
          orbitRef.current.update?.();
        }
        return;
      }
      if (mmb.type === 'measure') {
        const end = pickMeasurePoint(sceneView, nx, ny, cam, mmb.start?.y || 0)
          || mmb.end
          || mmb.start;
        mmb.end = end;
        mmb.paneRect = paneRect || mmb.paneRect;
        mmb.camera = cam;
        setMeasureScreen(buildMeasureOverlay(
          mmb.start,
          end,
          cam,
          mmb.paneRect,
          editorSettingsRef.current?.measureDisplayUnit,
        ));
        return;
      }
    }

    const drag = dragRef.current;
    if (tool === 'snap' && runtimeRef.current && world && !drag) {
      const hoverPick = pointerNorm(e, { activate: false });
      updateSnapHover(
        { tool, runtimeRef, snapSource },
        {
          nx: hoverPick.nx,
          ny: hoverPick.ny,
          cam: hoverPick.camera || runtimeRef.current.sceneView.camera,
          sceneView: runtimeRef.current.sceneView,
        },
      );
    }
    if (!drag || !runtimeRef.current || !world) return;
    const { nx, ny, localX, localY, camera } = pointerNorm(e, { activate: false });
    const sceneView = runtimeRef.current.sceneView;
    const cam = drag.camera || camera || sceneView.camera;

    if (drag.type === 'marquee') {
      setMarqueeScreen({
        x0: drag.startLocal.x,
        y0: drag.startLocal.y,
        x1: localX,
        y1: localY,
      });
      drag.currentNdc = { x: nx, y: ny };
      return;
    }

    if (drag.type === 'uvEdit') {
      moveUvDrag(drag, e, {
        uvEdit, sceneView, nx, ny, cam, gridSize, gridSnap, editorSettings: editorSettingsRef.current,
      });
      return;
    }

    if (drag.type === 'create') {
      const point = sceneView.pickConstructionPoint(nx, ny, 0, cam);
      if (!point) return;
      const g = gridSnap ? gridSize : 1;
      drag.current = {
        x: gridSnap ? snapToGrid(point.x, g) : point.x,
        y: 0,
        z: gridSnap ? snapToGrid(point.z, g) : point.z,
      };
      updateCreatePreview(drag);
      return;
    }

    if (drag.type === 'pivot') {
      const raycaster = sceneView.getRaycaster(nx, ny, cam);
      const sample = sceneView.gizmo.sampleDrag(raycaster.ray);
      if (!sample) return;
      const altFine = e.altKey;
      const freeMove = !gridSnap && !altFine;
      const snapStep = altFine ? 1 : gridSize;
      let scalar = sample.deltaEditor;
      if (!freeMove) {
        scalar = Math.round(scalar / snapStep) * snapStep;
      }
      const dir = sample.dir
        ? { x: sample.dir[0], y: sample.dir[1], z: sample.dir[2] }
        : {
          x: drag.axis === 'x' ? 1 : 0,
          y: drag.axis === 'y' ? 1 : 0,
          z: drag.axis === 'z' ? 1 : 0,
        };
      for (const s of drag.beforeStates) {
        restorePivotState(world, s.before);
        const target = {
          x: s.startPos.x + dir.x * scalar,
          y: s.startPos.y + dir.y * scalar,
          z: s.startPos.z + dir.z * scalar,
        };
        const actor = world.getActor(s.actorId);
        if (!actor) continue;
        applyActorWorldPivotPosition(actor, target, world);
        runtimeRef.current?.sceneView?.updateActorTransform?.(actor);
        for (const row of s.before.children || []) {
          const child = world.getActor(row.actorId);
          if (child) runtimeRef.current?.sceneView?.updateActorTransform?.(child);
        }
      }
      runtimeRef.current?.sceneView?.setSelection?.(selectedActorIds, world);
      return;
    }

    if (drag.type === 'move') {
      const raycaster = sceneView.getRaycaster(nx, ny, cam);
      const sample = sceneView.gizmo.sampleDrag(raycaster.ray);
      if (!sample) return;
      // Alt fine-snap only when not Alt-duplicating — duplicates stay on the construction grid.
      const altFine = e.altKey && !drag.duplicated;
      // Snap off = freeform. Alt = temporary 1-unit snap. Otherwise construction grid.
      const freeMove = !gridSnap && !altFine && !drag.duplicated;
      const snapStep = altFine ? 1 : gridSize;
      const delta = sample.deltaEditor;
      const dir = sample.dir
        ? { x: sample.dir[0], y: sample.dir[1], z: sample.dir[2] }
        : null;
      const twoD = tool === 'snap' && snapTwoD;
      const lockedAxis = twoD ? lockedAxisForView(activePaneCameraMode?.() || 'perspective') : null;
      const updates = drag.beforeStates.map((s) => {
        const position = { ...s.startPos };
        const skipGrid = freeMove || twoD;
        if (dir && gizmoSpace === 'local') {
          let scalar = delta;
          if (!skipGrid) scalar = Math.round(scalar / snapStep) * snapStep;
          position.x = s.startPos.x + dir.x * scalar;
          position.y = s.startPos.y + dir.y * scalar;
          position.z = s.startPos.z + dir.z * scalar;
        } else {
          const sizeAlong = s.snapSize?.[drag.axis] ?? null;
          if (skipGrid) {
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
        if (lockedAxis) position[lockedAxis] = s.startPos[lockedAxis];
        return { actorId: s.actorId, position };
      });
      previewActorPositions(updates);
      if (tool === 'snap' && snapSource) {
        const refreshed = sceneView.refreshSnapSourceWorld?.(snapSource) || snapSource;
        sceneView.setSnapHelperPivot?.(refreshed.world);
      }
      return;
    }

    if (drag.type === 'rotate') {
      const raycaster = sceneView.getRaycaster(nx, ny, cam);
      const sample = sceneView.gizmo.sampleDrag(raycaster.ray);
      if (!sample || sample.deltaDegrees == null) return;
      const raw = sample.deltaDegrees;
      const rotStep = editorSettingsRef.current?.rotationSnapDegrees ?? 5;
      // Alt free-rotate only when not Alt-duplicating — duplicates use rotation snap.
      const altFree = e.altKey && !drag.duplicated;
      const useRotSnap = (gridSnap || drag.duplicated) && !altFree;
      const snapDeg = useRotSnap
        ? Math.round(raw / rotStep) * rotStep
        : raw;
      if (drag.snapPivot) {
        const startWorldById = new Map(drag.beforeStates.map((s) => [s.actorId, s.startWorld]));
        rotateActorsAroundPivot(
          world,
          drag.beforeStates.map((s) => s.actorId),
          startWorldById,
          drag.snapPivot,
          drag.axis,
          snapDeg,
        );
        for (const s of drag.beforeStates) {
          const actor = world.getActor(s.actorId);
          if (!actor) continue;
          runtimeRef.current?.refreshBrushCarveDependents?.(actor);
          runtimeRef.current?.refreshActor?.(actor);
        }
        runtimeRef.current?.setSelection?.(selectedActorIds);
        return;
      }
      const updates = drag.beforeStates.map((s) => {
        const actor = world?.getActor?.(s.actorId);
        if (actor?.getComponent?.('PlayerSpawn')) {
          // Add the drag to the arrow's facing. Adding it to a flipped Euler Y turns the arrow backwards.
          const yaw = spawnYawDegreesFromRotation(s.startRot);
          const nextYaw = drag.axis === 'y' ? yaw + snapDeg : yaw;
          return { actorId: s.actorId, rotation: { x: 0, y: nextYaw, z: 0 } };
        }
        const rotation = { ...s.startRot };
        rotation[drag.axis] = s.startRot[drag.axis] + snapDeg;
        return { actorId: s.actorId, rotation };
      });
      previewActorLocalTransforms(updates);
      return;
    }

    if (drag.type === 'scale') {
      const raycaster = sceneView.getRaycaster(nx, ny, cam);
      const sample = sceneView.gizmo.sampleDrag(raycaster.ray);
      if (!sample || sample.deltaEditor == null) return;
      // 100 editor units of drag ≈ +1.0 scale on that axis (or all axes for xyz).
      const factor = sample.deltaEditor / 100;
      const scaleStep = editorSettingsRef.current?.scaleSnapIncrement ?? 0.1;
      const altFree = e.altKey && !drag.duplicated;
      const useScaleSnap = (gridSnap || drag.duplicated) && !altFree && scaleStep > 0;
      const uniform = drag.axis === 'xyz';
      const axes = uniform ? ['x', 'y', 'z'] : [drag.axis];
      if (drag.snapPivot) {
        const startWorldById = new Map(drag.beforeStates.map((s) => [s.actorId, s.startWorld]));
        for (const s of drag.beforeStates) {
          const per = { x: 1, y: 1, z: 1, sx: 1, sy: 1, sz: 1 };
          for (const axis of axes) {
            let next = s.startScale[axis] + factor;
            if (useScaleSnap) next = Math.round(next / scaleStep) * scaleStep;
            next = Math.max(0.01, next);
            per[axis] = next / (s.startScale[axis] || 1);
            per[`s${axis}`] = next / (s.startScale[axis] || 1);
          }
          scaleActorsAroundPivot(world, [s.actorId], startWorldById, drag.snapPivot, per);
          const actor = world.getActor(s.actorId);
          if (!actor) continue;
          runtimeRef.current?.refreshBrushCarveDependents?.(actor);
          runtimeRef.current?.refreshActor?.(actor);
        }
        runtimeRef.current?.setSelection?.(selectedActorIds);
        return;
      }
      const updates = drag.beforeStates.map((s) => {
        const scale = { ...s.startScale };
        for (const axis of axes) {
          let next = s.startScale[axis] + factor;
          if (useScaleSnap) {
            next = Math.round(next / scaleStep) * scaleStep;
          }
          scale[axis] = Math.max(0.01, next);
        }
        return { actorId: s.actorId, scale };
      });
      previewActorLocalTransforms(updates);
      return;
    }

    if (drag.type === 'faceMove') {
      const raycaster = sceneView.getRaycaster(nx, ny, cam);
      const sample = sceneView.gizmo.sampleDrag(raycaster.ray);
      if (!sample || sample.deltaEditor == null) return;
      const constraint = sample.axis === 'normal' ? 'normal' : sample.axis;
      const worldDir = sample.dir || drag.dir || null;
      const result = previewFaceMove(constraint, sample.deltaEditor, {
        worldDir,
        gridSize,
        snapEnabled: e.altKey ? false : gridSnap,
        hintLocal: drag.hintLocal,
      });
      if (!result.ok && result.code && result.code !== 'NO_CHANGE') {
        setStatus(result.message || `Invalid: ${result.code}`);
      }
      return;
    }

    if (drag.type === 'resize') {
      const raycaster = sceneView.getRaycaster(nx, ny, cam);
      const sample = sceneView.gizmo.sampleDrag(raycaster.ray);
      if (!sample) return;
      const snap = e.altKey || !gridSnap ? 1 : gridSize;
      const result = resizeBrushFace({
        position: drag.before.position,
        size: drag.before.size,
        axis: drag.axis,
        sign: drag.sign,
        delta: sample.deltaEditor,
        gridSize: snap,
      });
      previewBrushGeometry(drag.actorId, result.size, result.position);
    }
  };

  return onPointerMove;
}
