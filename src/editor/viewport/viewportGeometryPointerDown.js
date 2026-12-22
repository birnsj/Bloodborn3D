import { isSubtractBrush, isWorldSolidActor } from '../../geometry/brushBoolean.js';
import { filterGizmoAxisForOrtho } from './viewportRuntimeBridge.js';
import { toggleGeometryItem } from '../geometryEditing/geometrySelection.js';
import { isAdditiveSelectEvent } from './selectionModifiers.js';

/**
 * Left-button press in Geometry Face / Edge / Vertex mode: pick (converting a Brush to a ConvexBrush when
 * needed), start a face-move gizmo drag, or start a marquee. Always consumes the press.
 *
 * Moved out of Viewport.jsx's onPointerDown unchanged. `ctx` carries the live editor state and callbacks;
 * `pick` carries the pointer position already resolved for this press.
 *
 * @param {React.PointerEvent} e
 * @param {object} ctx editor state, refs and callbacks from Viewport
 * @param {{nx:number, ny:number, cam:object, localX:number, localY:number, sceneView:object}} pick
 */
export function handleGeometryPointerDown(e, ctx, pick) {
  const {
    dragRef,
    orbitRef,
    geometryMode,
    geometrySelection,
    activePaneCameraMode,
    beginFaceMoveDrag,
    convertActorToConvexBrush,
    selectActor,
    setGeometrySelection,
    setStatus,
  } = ctx;
  const { nx, ny, cam, localX, localY, sceneView } = pick;

  /** Actor pick with subtractive cutter preference (same as Select tool). */
  const selectUnderCursor = () => {
    const actorId = sceneView.pickActorId?.(nx, ny, cam, { preferWorldSolid: e.altKey });
    if (!actorId) return false;
    selectActor(actorId, { additive: isAdditiveSelectEvent(e) });
    return true;
  };

  /**
   * If the click hit a parametric Brush, convert it then re-pick.
   * Select alone does not convert — only an edit-mode pick does.
   * World Solid / subtract brushes are not convertible: fall through to actor select
   * so Geometry mode on a subtractive map does not spam Convert dialogs.
   * @returns {'converted'|'blocked'|'select'|'none'}
   */
  const tryConvertBrushUnderCursor = () => {
    const surfaceHit = sceneView.pickSurface?.(nx, ny, cam);
    if (!surfaceHit || surfaceHit.componentType === 'ConvexBrush') return 'none';
    if (surfaceHit.componentType !== 'Brush') {
      setStatus(
        `Cannot edit ${surfaceHit.componentType} with Face/Edge/Vertex — only Brush → ConvexBrush.`,
      );
      return 'blocked';
    }
    const actor = sceneView._actorMeshes?.get(surfaceHit.actorId)?.actor || null;
    const brush = actor?.getComponent?.('Brush');
    if (isWorldSolidActor(actor) || isSubtractBrush(brush)) {
      // Carved walls hit World Solid via pickSurface; do not open Convert.
      selectUnderCursor();
      setStatus(
        isWorldSolidActor(actor)
          ? 'World Solid is not face-editable — selected actor instead. Use Surface for materials.'
          : 'Subtract brushes are not face-editable — selected actor instead.',
      );
      return 'select';
    }
    const result = convertActorToConvexBrush?.(surfaceHit.actorId, { notifyOnFail: true });
    if (!result?.ok) {
      setStatus(result?.message || 'Could not convert brush for geometry edit.');
      return 'blocked';
    }
    selectActor(surfaceHit.actorId, { additive: false });
    return 'converted';
  };

  const gizmoHit = sceneView.pickGizmo(nx, ny, cam);
  if (gizmoHit && geometrySelection?.items?.length && gizmoHit.kind === 'move') {
    const axisOk = filterGizmoAxisForOrtho(activePaneCameraMode(), gizmoHit.axis);
    if (!axisOk && gizmoHit.axis !== 'normal') {
      setStatus('Axis locked in orthographic view');
      return;
    }
    const raycaster = sceneView.getRaycaster(nx, ny, cam);
    sceneView.gizmo.beginDrag(gizmoHit, raycaster.ray);
    if (!beginFaceMoveDrag()) return;
    dragRef.current = {
      type: 'faceMove',
      axis: gizmoHit.axis,
      dir: gizmoHit.dir || null,
      hintLocal: null,
    };
    if (orbitRef.current) orbitRef.current.enabled = false;
    e.currentTarget.setPointerCapture(e.pointerId);
    return;
  }
  if (geometryMode === 'edge') {
    let edgeHit = sceneView.pickGeometryEdge?.(nx, ny, cam, {
      xray: e.altKey,
    });
    if (!edgeHit) {
      const prep = tryConvertBrushUnderCursor();
      if (prep === 'blocked' || prep === 'select') return;
      if (prep === 'converted') {
        edgeHit = sceneView.pickGeometryEdge?.(nx, ny, cam, { xray: e.altKey });
      }
    }
    if (edgeHit) {
      const next = toggleGeometryItem(geometrySelection, {
        actorId: edgeHit.actorId,
        id: edgeHit.edgeKey,
        mode: 'edge',
        additive: e.shiftKey || e.ctrlKey || e.metaKey,
      });
      setGeometrySelection(next, { additive: e.shiftKey || e.ctrlKey || e.metaKey });
      setStatus(
        next.items.length
          ? `Edge ${edgeHit.edgeKey} (${next.items.reduce((n, it) => n + it.ids.length, 0)} selected)`
          : 'Edge selection cleared',
      );
    } else if (!(e.shiftKey || e.ctrlKey || e.metaKey)) {
      // Empty click — start marquee
      dragRef.current = {
        type: 'marquee',
        mode: 'edge',
        startNdc: { x: nx, y: ny },
        startLocal: { x: localX, y: localY },
        additive: e.shiftKey || e.ctrlKey || e.metaKey,
        camera: cam,
      };
      if (orbitRef.current) orbitRef.current.enabled = false;
      e.currentTarget.setPointerCapture(e.pointerId);
      setStatus('Edge mode — drag marquee or click near an edge (Alt = x-ray)');
    }
    return;
  }
  if (geometryMode === 'vertex') {
    let vertHit = sceneView.pickGeometryVertex?.(nx, ny, cam, {
      xray: e.altKey,
    });
    if (!vertHit) {
      const prep = tryConvertBrushUnderCursor();
      if (prep === 'blocked' || prep === 'select') return;
      if (prep === 'converted') {
        vertHit = sceneView.pickGeometryVertex?.(nx, ny, cam, { xray: e.altKey });
      }
    }
    if (vertHit) {
      const next = toggleGeometryItem(geometrySelection, {
        actorId: vertHit.actorId,
        id: vertHit.vertexId,
        mode: 'vertex',
        additive: e.shiftKey || e.ctrlKey || e.metaKey,
      });
      setGeometrySelection(next, { additive: e.shiftKey || e.ctrlKey || e.metaKey });
      setStatus(
        next.items.length
          ? `Vertex ${vertHit.vertexId} (${next.items.reduce((n, it) => n + it.ids.length, 0)} selected) · Move only`
          : 'Vertex selection cleared',
      );
    } else if (!(e.shiftKey || e.ctrlKey || e.metaKey)) {
      dragRef.current = {
        type: 'marquee',
        mode: 'vertex',
        startNdc: { x: nx, y: ny },
        startLocal: { x: localX, y: localY },
        additive: e.shiftKey || e.ctrlKey || e.metaKey,
        camera: cam,
      };
      if (orbitRef.current) orbitRef.current.enabled = false;
      e.currentTarget.setPointerCapture(e.pointerId);
      setStatus('Vertex mode — drag marquee or click near a vertex · Move only');
    }
    return;
  }
  let faceHit = sceneView.pickGeometryFace?.(nx, ny, cam);
  let didConvert = false;
  if (!faceHit) {
    const prep = tryConvertBrushUnderCursor();
    if (prep === 'blocked' || prep === 'select') return;
    if (prep === 'converted') {
      didConvert = true;
      faceHit = sceneView.pickGeometryFace?.(nx, ny, cam);
    }
  }
  if (faceHit) {
    const next = toggleGeometryItem(geometrySelection, {
      actorId: faceHit.actorId,
      id: faceHit.faceId,
      mode: 'face',
      additive: e.shiftKey || e.ctrlKey || e.metaKey,
    });
    setGeometrySelection(next, { additive: e.shiftKey || e.ctrlKey || e.metaKey });
    const count = next.items.reduce((n, it) => n + it.ids.length, 0);
    setStatus(
      next.items.length
        ? `${didConvert ? 'Converted · ' : ''}Face ${faceHit.faceId} (${count} selected)`
        : 'Face selection cleared',
    );
  } else if (!(e.shiftKey || e.ctrlKey || e.metaKey)) {
    dragRef.current = {
      type: 'marquee',
      mode: 'face',
      startNdc: { x: nx, y: ny },
      startLocal: { x: localX, y: localY },
      additive: e.shiftKey || e.ctrlKey || e.metaKey,
      camera: cam,
    };
    if (orbitRef.current) orbitRef.current.enabled = false;
    e.currentTarget.setPointerCapture(e.pointerId);
    setStatus('Face mode — drag marquee or click a face');
  }
  return;
}
