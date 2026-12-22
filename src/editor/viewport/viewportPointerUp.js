import { WALL_MODULE_SIZE } from '../../core/units.js';
import { snapshotPivotState } from '../../core/contentOffset.js';
import { toggleGeometryItem } from '../geometryEditing/geometrySelection.js';
import {
  normalizeMarqueeNdc,
  marqueeSelectActors,
  marqueeSelectGeometry,
} from './marqueeSelection.js';

/**
 * Pointer-up / pointer-cancel on the Level Editor viewport canvas: finishes the active drag (marquee
 * select, brush create, pivot, move/rotate/scale gizmo, face resize, face/edge/vertex move) and commits it
 * as an undoable edit. Also ends middle-mouse measure / pan sessions.
 *
 * Moved out of Viewport.jsx unchanged. Viewport builds this fresh on every render and passes the live
 * editor state in `ctx`, so the handler sees the same values it saw as a closure.
 *
 * @param {object} ctx editor state, refs and callbacks from Viewport (see destructuring below)
 * @returns {(e: React.PointerEvent) => void}
 */
export function createViewportPointerUp(ctx) {
  const {
    mode,
    world,
    gridSize,
    geometryMode,
    geometrySelection,
    selectedActorIds,
    runtimeRef,
    orbitRef,
    dragRef,
    mmbSessionRef,
    flyModeRef,
    pointerNorm,
    setMeasureScreen,
    setMarqueeScreen,
    setStatus,
    selectActor,
    setGeometrySelection,
    createBrushAtBounds,
    commitPivotChanges,
    commitTransforms,
    commitBrushGeometry,
    commitFaceMove,
    uvEdit,
    tool,
    snapSource,
    setSnapSource,
  } = ctx;

  const onPointerUp = (e) => {
    const mmb = mmbSessionRef.current;
    if (mmb && (e.button === 1 || e.pointerId === mmb.pointerId)) {
      mmbSessionRef.current = null;
      setMeasureScreen(null);
      if (mmb.type === 'pan' && orbitRef.current && mode === 'edit' && !dragRef.current) {
        orbitRef.current.enabled = !flyModeRef.current;
      }
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        /* ignore */
      }
      if (e.button === 1) return;
    }

    const drag = dragRef.current;
    if (!drag) return;

    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }

    if (drag.type === 'marquee') {
      const { nx, ny, camera } = pointerNorm(e, { activate: false });
      const endNdc = drag.currentNdc || { x: nx, y: ny };
      const marquee = normalizeMarqueeNdc(drag.startNdc, endNdc);
      const cam = drag.camera || camera || runtimeRef.current?.sceneView?.camera;
      const sceneView = runtimeRef.current?.sceneView;
      setMarqueeScreen(null);
      const tiny = !marquee
        || (Math.abs(marquee.maxX - marquee.minX) < 0.01
          && Math.abs(marquee.maxY - marquee.minY) < 0.01);
      if (!tiny && sceneView && cam) {
        if (drag.mode === 'actor') {
          const ids = marqueeSelectActors(sceneView._actorMeshes, cam, marquee, {
            isSelectable: (_id, entry) => {
              const actor = entry?.actor;
              if (!actor) return true;
              if (sceneView._isActorEditorLocked?.(actor, actor.world)) return false;
              return sceneView._isActorEditorVisible?.(actor, actor.world) !== false;
            },
          });
          if (drag.additive && selectedActorIds.length) {
            const set = new Set(selectedActorIds);
            for (const id of ids) set.add(id);
            // select each newly added
            for (const id of ids) selectActor(id, { additive: true });
            if (!ids.length && !drag.additive) selectActor(null);
          } else if (ids.length) {
            selectActor(null);
            for (let i = 0; i < ids.length; i += 1) {
              selectActor(ids[i], { additive: i > 0 });
            }
            setStatus(`Marquee selected ${ids.length} actor(s)`);
          } else {
            selectActor(null);
          }
        } else {
          const hits = marqueeSelectGeometry(drag.mode, sceneView, world, cam, marquee);
          let next = drag.additive ? geometrySelection : null;
          for (const hit of hits) {
            next = toggleGeometryItem(next, {
              actorId: hit.actorId,
              id: hit.id,
              mode: drag.mode,
              additive: true,
            });
          }
          setGeometrySelection(next, { additive: Boolean(drag.additive) });
          setStatus(
            hits.length
              ? `Marquee selected ${hits.length} ${drag.mode}(s)`
              : `${drag.mode} marquee — nothing hit`,
          );
        }
      } else if (drag.mode === 'actor' && !drag.additive) {
        selectActor(null);
      } else if (drag.mode !== 'actor' && !drag.additive) {
        setGeometrySelection(null);
      }
      dragRef.current = null;
      if (orbitRef.current && mode === 'edit') orbitRef.current.enabled = true;
      return;
    }

    if (drag.type === 'create') {
      runtimeRef.current?.sceneView.setCreatePreview(null);
      createBrushAtBounds(drag.kind, drag.start, {
        x: drag.current.x,
        y: drag.kind === 'box' || drag.kind === 'subtract'
          ? gridSize
          : drag.kind === 'ceiling'
            ? WALL_MODULE_SIZE
            : drag.current.y,
        z: drag.current.z,
      });
    } else if (drag.type === 'pivot') {
      runtimeRef.current?.sceneView.gizmo.endDrag();
      const changes = drag.beforeStates.map((s) => {
        const actor = world.getActor(s.actorId);
        return {
          before: s.before,
          after: actor ? snapshotPivotState(actor, world) : s.before,
        };
      });
      commitPivotChanges(changes, 'Edit pivot');
    } else if (drag.type === 'move' || drag.type === 'rotate' || drag.type === 'scale') {
      runtimeRef.current?.sceneView.gizmo.endDrag();
      const label = drag.type === 'move' ? 'Move' : drag.type === 'rotate' ? 'Rotate' : 'Scale';
      const changes = drag.beforeStates.map((s) => {
        const actor = world.getActor(s.actorId);
        return {
          actorId: s.actorId,
          before: s.before,
          after: actor ? actor.transform.toJSON() : s.before,
        };
      });
      commitTransforms(changes, label);
      if (tool === 'snap' && snapSource) {
        const refreshed = runtimeRef.current?.sceneView?.refreshSnapSourceWorld?.(snapSource) || snapSource;
        setSnapSource?.(refreshed);
        runtimeRef.current?.sceneView?.setSnapHelperPivot?.(refreshed.world);
      }
    } else if (drag.type === 'resize') {
      runtimeRef.current?.sceneView.gizmo.endDrag();
      const actor = world.getActor(drag.actorId);
      const brush = actor?.getComponent('Brush');
      if (actor && brush) {
        // Store local transform for undo (SetBrushGeometry uses position field).
        commitBrushGeometry([{
          actorId: drag.actorId,
          before: {
            size: drag.beforeLocal.size,
            position: drag.beforeLocal.transform.position,
          },
          after: {
            size: { ...brush.size },
            position: { ...actor.transform.position },
          },
        }], 'Resize');
      }
    } else if (drag.type === 'uvEdit') {
      uvEdit.endDrag(drag);
    } else if (drag.type === 'faceMove') {
      runtimeRef.current?.sceneView.gizmo.endDrag();
      const label = geometryMode === 'edge'
        ? 'Move edges'
        : geometryMode === 'vertex'
          ? 'Move vertices'
          : 'Move faces';
      const result = commitFaceMove(label);
      if (result?.ok) {
        setStatus(
          geometryMode === 'edge'
            ? 'Moved edges'
            : geometryMode === 'vertex'
              ? 'Moved vertices'
              : 'Moved faces',
        );
      }
    }

    dragRef.current = null;
    if (orbitRef.current && mode === 'edit') {
      orbitRef.current.enabled = true;
    }
  };

  return onPointerUp;
}
