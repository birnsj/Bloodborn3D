import { useCallback } from 'react';
import { emptyGeometrySelection, normalizeGeometrySelection } from '../geometryEditing/geometrySelection.js';
import { geometrySelectionWorldCenter, primaryFaceNormalWorld } from '../geometryEditing/faceMove.js';

// Pushes the selection, surface pick and geometry selection into the runtime. Moved verbatim out of
// EditorContext.jsx.
export function useSelectionVisualSync({
  setSelectedSurfaceState,
  setSelectedSurfacesState,
  setGeometrySelectionState,
  runtimeRef,
  geometrySelectionRef,
  worldRef,
}) {
  const syncSelectionVisual = useCallback((ids) => {
    runtimeRef.current?.setSelection(ids);
  }, []);

  const clearSelectedSurfaceState = useCallback(() => {
    setSelectedSurfacesState([]);
    setSelectedSurfaceState(null);
    runtimeRef.current?.sceneView?.setSurfaceSelection?.(null);
  }, []);

  const syncGeometrySelectionVisual = useCallback((sel) => {
    const normalized = normalizeGeometrySelection(sel);
    const empty = !normalized.items.length;
    const sceneView = runtimeRef.current?.sceneView;
    if (!sceneView) return;
    if (empty) {
      sceneView.setGeometrySelection?.(null, worldRef.current);
      return;
    }
    const faceNormalWorld = normalized.mode === 'face'
      ? primaryFaceNormalWorld(worldRef.current, normalized)
      : null;
    const center = geometrySelectionWorldCenter(worldRef.current, normalized);
    sceneView.setGeometrySelection?.(normalized, worldRef.current, {
      faceNormalWorld,
      gizmoCenter: center,
    });
  }, []);

  const clearGeometrySelectionState = useCallback(() => {
    const empty = emptyGeometrySelection(geometrySelectionRef.current?.mode || 'face');
    setGeometrySelectionState(empty);
    geometrySelectionRef.current = empty;
    runtimeRef.current?.sceneView?.setGeometrySelection?.(null, worldRef.current);
  }, []);

  return { syncSelectionVisual, clearSelectedSurfaceState, syncGeometrySelectionVisual, clearGeometrySelectionState };
}
