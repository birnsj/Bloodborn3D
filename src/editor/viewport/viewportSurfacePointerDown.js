import { pressUvFace } from './viewportUvEdit.js';
import { isAdditiveSelectEvent } from './selectionModifiers.js';

/**
 * Left-button press with a face-level tool active: Surface Selection, Align to Neighbor or UV edit.
 *
 * Surface and Align moved out of Viewport.jsx's onPointerDown unchanged; UV edit is the third tool in the
 * same family (it picks a face, then drags the texture).
 *
 * @param {React.PointerEvent} e
 * @param {object} ctx editor state, refs and callbacks from Viewport
 * @param {{nx:number, ny:number, cam:object, sceneView:object}} pick
 * @returns {boolean} true when the active tool is one of these and consumed the press
 */
export function handleSurfaceToolPointerDown(e, ctx, pick) {
  const {
    tool,
    selectActor,
    setSelectedSurface,
    setStatus,
    alignReferenceSurface,
    setAlignReferenceSurface,
    alignSurfaceToReference,
  } = ctx;
  const { nx, ny, cam, sceneView } = pick;

  // UV edit — drag the picked face's texture (or the whole object's, per the Face | Object switch).
  if (tool === 'uv') {
    return pressUvFace(e, { ...ctx, additive: isAdditiveSelectEvent(e) }, pick);
  }

  // Surface Selection mode — pick semantic surfaces without replacing actor select tool.
  // Shift+click toggles faces so RMB can apply to the whole set.
  // Ctrl/Cmd are not additive here — Ctrl+move orbits the camera in the Level viewport.
  if (tool === 'surface') {
    const additive = Boolean(e.shiftKey);
    const hit = sceneView.pickSurface?.(nx, ny, cam);
    if (hit) {
      // Surface first so setSelection skips the whole-brush tint on this actor.
      setSelectedSurface({
        actorId: hit.actorId,
        surfaceId: hit.surfaceId,
        meshUuid: hit.meshUuid || null,
        faceIndex: hit.faceIndex,
      }, { additive });
      selectActor(hit.actorId, { additive });
      setStatus(additive
        ? `Surface ${hit.surfaceId} (multi-select)`
        : `Surface ${hit.surfaceId} on ${hit.componentType}`);
    } else if (!additive) {
      setSelectedSurface(null);
      selectActor(null);
    }
    return true;
  }

  // Align to Neighbor — first click reference, second click target.
  if (tool === 'align') {
    const hit = sceneView.pickSurface?.(nx, ny, cam);
    if (!hit) {
      setStatus('Align: click a surface (Esc cancels).');
      return true;
    }
    const picked = {
      actorId: hit.actorId,
      surfaceId: hit.surfaceId,
      meshUuid: hit.meshUuid || null,
      faceIndex: hit.faceIndex,
    };
    setSelectedSurface(picked);
    selectActor(hit.actorId, { additive: false });
    if (!alignReferenceSurface) {
      setAlignReferenceSurface(picked);
      setStatus(`Align reference: ${hit.surfaceId} — click target surface.`);
      return true;
    }
    const result = alignSurfaceToReference(picked);
    if (!result.ok) {
      setStatus(result.reason || 'Align failed.');
    }
    return true;
  }

  return false;
}
