import { intersectRayWithFrame } from '../../rules/uvEditOps.js';

/**
 * Viewport side of UV edit mode: turns pointer and key events into calls on the `uvEdit` API from
 * EditorContext (provider/useUvEditMode.js). No state of its own.
 */

/** Snap and step settings the UV ops read, in the shape rules/uvEditOps.js expects. */
export function uvEditSettings({ gridSize, gridSnap, editorSettings }) {
  return {
    gridSize,
    gridSnap,
    rotationSnapDegrees: editorSettings?.rotationSnapDegrees ?? 5,
    scaleSnapIncrement: editorSettings?.scaleSnapIncrement ?? 0.1,
  };
}

/** Camera ray in world metres, as plain arrays. */
function pointerRay(sceneView, nx, ny, cam) {
  const ray = sceneView.getRaycaster(nx, ny, cam).ray;
  return {
    origin: [ray.origin.x, ray.origin.y, ray.origin.z],
    dir: [ray.direction.x, ray.direction.y, ray.direction.z],
  };
}

function cameraPos(cam) {
  return cam?.position ? [cam.position.x, cam.position.y, cam.position.z] : null;
}

/** Pointer on the current UV face plane, so a widget press does not start from the handle mesh. */
function widgetFaceHit(sceneView, nx, ny, cam, surface) {
  const frame = sceneView.getUvEditFrame?.(surface.actorId, surface.surfaceId, null, cameraPos(cam));
  const ray = pointerRay(sceneView, nx, ny, cam);
  const point = frame ? intersectRayWithFrame(frame, ray.origin, ray.dir) : null;
  return {
    actorId: surface.actorId,
    surfaceId: surface.surfaceId,
    meshUuid: surface.meshUuid || null,
    faceIndex: surface.faceIndex,
    point: point ? { x: point[0], y: point[1], z: point[2] } : null,
  };
}

function captureUvPointer(e) {
  try {
    e.currentTarget.setPointerCapture(e.pointerId);
  } catch {
    /* ignore */
  }
}

/** Pointer moved while a UV drag is active (Alt = free, ignores the grid). */
export function moveUvDrag(drag, e, { uvEdit, sceneView, nx, ny, cam, gridSize, gridSnap, editorSettings }) {
  uvEdit.updateDrag(drag, {
    ray: pointerRay(sceneView, nx, ny, cam),
    settings: uvEditSettings({ gridSize, gridSnap, editorSettings }),
    free: e.altKey,
  });
}

/** Mouse press on a face in UV mode. Returns true (the press is always consumed in this mode). */
export function pressUvFace(e, ctx, pick) {
  const { uvEdit, transformMode, dragRef, orbitRef, setStatus, additive } = ctx;
  const { nx, ny, cam, sceneView } = pick;
  const widgetHit = sceneView.pickUvFaceWidget?.(nx, ny, cam);
  let hit = null;
  let widgetHandle = null;
  if (widgetHit?.handle) {
    const surface = sceneView.getUvWidgetSurface?.() || sceneView.selectedSurface;
    if (!surface?.actorId || !surface?.surfaceId) {
      setStatus('UV: click a face to edit its texture (Esc exits).');
      return true;
    }
    hit = widgetFaceHit(sceneView, nx, ny, cam, surface);
    widgetHandle = widgetHit.handle;
  } else {
    hit = sceneView.pickSurface?.(nx, ny, cam);
  }
  if (!hit) {
    setStatus('UV: click a face to edit its texture (Esc exits).');
    return true;
  }
  const drag = uvEdit.beginDrag({
    hit, camera: cam, transformMode, additive, widgetHandle,
  });
  if (!drag) return true;
  dragRef.current = drag;
  if (orbitRef.current) orbitRef.current.enabled = false;
  captureUvPointer(e);
  return true;
}

const ARROW_KEYS = new Set(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown']);

/**
 * Keys that belong to UV mode. Returns true when the key was used.
 *  T / E / R   scroll / rotate / scale (no gizmo, so the tool stays UV)
 *  Arrows      one step; Shift = a tenth of a step
 * W is not claimed: it is free-fly forward in the viewport, and it must not leave UV mode either.
 */
export function handleUvModeKey(e, ctx) {
  const {
    uvEdit, transformMode, setTransformMode, setPivotEditMode, setStatus,
    gridSize, gridSnap, editorSettingsRef,
  } = ctx;
  if (e.ctrlKey || e.metaKey || e.altKey) return false;
  const k = e.key.toLowerCase();
  if (k === 'w') return true;
  const modes = { t: 'move', e: 'rotate', r: 'scale' };
  if (modes[k]) {
    e.preventDefault();
    setPivotEditMode(false);
    setTransformMode(modes[k]);
    setStatus(`UV ${{ t: 'scroll (T)', e: 'rotate (E)', r: 'scale (R)' }[k]}`);
    return true;
  }
  if (ARROW_KEYS.has(e.key)) {
    e.preventDefault();
    uvEdit.nudge({
      key: e.key,
      fine: e.shiftKey,
      transformMode,
      settings: uvEditSettings({ gridSize, gridSnap, editorSettings: editorSettingsRef.current }),
    });
    return true;
  }
  return false;
}
