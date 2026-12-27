import { useCallback } from 'react';
import { computePlacePose, selectPlacementHit } from '../creation/surfacePlacement.js';
import { previewSizeForPayload, previewBoundsForPayload } from '../creation/commitCreatePlacement.js';

/** Clearance above the hit so an upright actor's centre pivot clears the floor. */
function placeHalfHeight(payload) {
  if (payload?.envType === 'reflectionProbe') {
    // Probe pivot is sphere centre; width is diameter in editor units (default 100).
    const diameter = Number(payload.width);
    return Math.max(10, (Number.isFinite(diameter) ? diameter : 100) / 2);
  }
  return 0;
}

// Armed / dragged placement ghost: pick the surface pose and show the preview. Moved verbatim out of
// Viewport.jsx.
export function useViewportPlacementPreview({
  runtimeRef,
  gridSize,
  gridSnap,
  placeSessionRef,
}) {
  const clearPlacementSession = useCallback(() => {
    placeSessionRef.current = null;
    runtimeRef.current?.sceneView?.setPlacementPreview(null);
  }, [runtimeRef]);

  const resolveSurfacePose = useCallback((nx, ny, payload, candidateIndex = 0, camera = undefined) => {
    const sceneView = runtimeRef.current?.sceneView;
    if (!sceneView) return { valid: false, position: null, reason: 'No view' };
    const cam = camera || sceneView.camera;
    const hits = sceneView.pickWorldHits(nx, ny, cam);
    const placement = payload?.placement || 'upright';
    const halfHeight = placeHalfHeight(payload);
    const lightLift = payload?.placeKind === 'light' && placement === 'upright' ? 40 : 0;
    const { hit, candidates, index } = selectPlacementHit(hits, {
      placement,
      candidateIndex,
    });
    if (!hit) {
      // Fall back to construction plane so empty scenes still place.
      const plane = sceneView.pickConstructionPoint(nx, ny, 0, cam);
      if (!plane) return { valid: false, position: null, reason: 'No surface', candidates: [] };
      const pose = computePlacePose(
        { point: plane, normal: { x: 0, y: 1, z: 0 }, surfaceKind: 'support' },
        { placement, gridSize, gridSnap, halfHeight, lightLift },
      );
      return { ...pose, candidates: [], index: 0 };
    }
    const pose = computePlacePose(hit, {
      placement,
      gridSize,
      gridSnap,
      halfHeight,
      lightLift,
    });
    return { ...pose, candidates, index };
  }, [runtimeRef, gridSize, gridSnap]);

  const updatePlacementPreview = useCallback((pose, payload) => {
    const sceneView = runtimeRef.current?.sceneView;
    if (!sceneView) return;
    if (!pose?.position) {
      sceneView.setPlacementPreview(null);
      return;
    }
    const bounds = previewBoundsForPayload(payload, pose.position, gridSize);
    sceneView.setPlacementPreview({
      position: pose.position,
      size: previewSizeForPayload(payload, gridSize),
      valid: pose.valid !== false,
      normal: pose.normal,
      rotation: pose.rotation,
      gridSnap,
      kind: bounds?.kind || null,
      min: bounds?.min || null,
      max: bounds?.max || null,
      gridSize,
      meshAssetId: payload?.assetKind === 'mesh' ? payload.assetId : null,
    });
  }, [runtimeRef, gridSize, gridSnap]);

  return { clearPlacementSession, resolveSurfacePose, updatePlacementPreview };
}
