import { snapToGrid } from '../../core/units.js';
import { buildMeasureOverlay, pickMeasurePoint } from './measureTool.js';

/** Middle mouse: measuring tape (hold) or Shift+drag pan. Moved verbatim out of Viewport.jsx. */
export function handleMiddleMousePointerDown(e, {
  pointerNorm, runtimeRef, orbitRef, mmbSessionRef, editorSettingsRef, setMeasureScreen,
}) {
  e.preventDefault();
  const { nx, ny, camera, paneRect } = pointerNorm(e, { activate: true });
  const sceneView = runtimeRef.current.sceneView;
  const cam = camera || sceneView.camera;
  const controls = orbitRef.current;
  if (e.shiftKey && cam && controls) {
    mmbSessionRef.current = {
      type: 'pan',
      pointerId: e.pointerId,
      lastX: e.clientX,
      lastY: e.clientY,
    };
    controls.enabled = false;
  } else {
    const start = pickMeasurePoint(sceneView, nx, ny, cam, 0);
    if (!start) return;
    mmbSessionRef.current = {
      type: 'measure',
      pointerId: e.pointerId,
      start,
      paneRect,
      camera: cam,
    };
    setMeasureScreen(buildMeasureOverlay(
      start,
      start,
      cam,
      paneRect,
      editorSettingsRef.current?.measureDisplayUnit,
    ));
  }
  try {
    e.currentTarget.setPointerCapture(e.pointerId);
  } catch {
    /* ignore */
  }
}

/**
 * Axis ViewHelper click, create-tool footprint drag start, and clip-point pick. Returns true when it
 * consumed the press. Moved verbatim out of Viewport.jsx (the `return;`s became `return true;`).
 */
export function handleViewHelperCreateAndClipPointerDown(e, {
  pick, paneId, paneRect, tool, clipSession, world, gridSize, gridSnap, shellSizeRef, orbitRef, dragRef,
  updateCreatePreview, addClipPoint,
}) {
  const { nx, ny, cam, sceneView } = pick;
  // Axis ViewHelper (perspective panes) — consume before scene picks.
  if (paneRect && cam && !cam.isOrthographicCamera) {
    const canvasH = shellSizeRef.current.height || 1;
    const scissor = {
      x: Math.round(paneRect.x || 0),
      y: Math.round(canvasH - (paneRect.y || 0) - (paneRect.height || 0)),
      width: Math.max(1, Math.round(paneRect.width || 0)),
      height: Math.max(1, Math.round(paneRect.height || 0)),
    };
    if (orbitRef.current?.target) {
      sceneView.setViewHelperCenter?.(orbitRef.current.target);
    }
    if (sceneView.handleViewHelperClick?.(e, paneId, cam, scissor)) {
      e.preventDefault();
      return true;
    }
  }

  // Create tools: start footprint drag on construction plane
  if (tool === 'box' || tool === 'wall' || tool === 'floor' || tool === 'ceiling' || tool === 'ramp' || tool === 'stair' || tool === 'column' || tool === 'arch' || tool === 'archRoman' || tool === 'archGothic' || tool === 'curvedWall' || tool === 'subtract') {
    const point = sceneView.pickConstructionPoint(nx, ny, 0, cam);
    if (!point) return true;
    const g = gridSnap ? gridSize : 1;
    const snapped = {
      x: gridSnap ? snapToGrid(point.x, g) : point.x,
      y: 0,
      z: gridSnap ? snapToGrid(point.z, g) : point.z,
    };
    dragRef.current = {
      type: 'create',
      kind: tool,
      start: snapped,
      current: snapped,
    };
    if (orbitRef.current) orbitRef.current.enabled = false;
    e.currentTarget.setPointerCapture(e.pointerId);
    updateCreatePreview(dragRef.current);
    return true;
  }

  // Clip session: pick grid-snapped world points on brush surfaces.
  if (clipSession && tool === 'geometry') {
    const hits = sceneView.pickWorldHits?.(nx, ny, cam) || [];
    const hit = hits.find((h) => h.point && (
      world.getActor(h.actorId)?.getComponent('ConvexBrush')
      || world.getActor(h.actorId)?.getComponent('Brush')
    )) || hits.find((h) => h.point);
    if (hit?.point) {
      addClipPoint([hit.point.x, hit.point.y, hit.point.z]);
    }
    return true;
  }
  return false;
}
