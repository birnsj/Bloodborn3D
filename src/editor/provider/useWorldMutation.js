import { useCallback } from 'react';
import { nextGeometrySelectionAfterActorChange, remappedGeometrySelection } from '../geometryEditing/geometrySelection.js';
import { nextSelectedSurfacesAfterActorChange } from '../surfaceSelection.js';

// The one path every edit takes: history execute / record, then resync and selection repair. Moved
// verbatim out of EditorContext.jsx.
export function useWorldMutation({
  syncSelectionVisual,
  syncGeometrySelectionVisual,
  setSelectedActorIds,
  mode,
  setSelectedSurfaceState,
  setSelectedSurfacesState,
  setGeometrySelectionState,
  runtimeRef,
  geometrySelectionRef,
  bump,
  setStatus,
  worldRef,
  selectedRef,
  historyRef,
}) {
  const afterWorldMutation = useCallback((options = {}) => {
    // Phase 2F.7C: default to incremental sync. Pass fullSync/resync:'full' for
    // complete reconstruction (load recovery, asset library refresh, etc.).
    const {
      resync = true,
      fullSync = false,
      selectIds,
      geometryLineageByActor = null,
    } = options;
    if (resync) {
      if (fullSync || resync === 'full') {
        runtimeRef.current?.resyncWorld();
      } else {
        runtimeRef.current?.syncIncremental?.();
      }
    }
    const nextIds = selectIds !== undefined ? selectIds : selectedRef.current;
    if (selectIds !== undefined) {
      setSelectedActorIds(selectIds);
      syncSelectionVisual(selectIds);
    } else {
      syncSelectionVisual(selectedRef.current);
    }
    // Drop surface picks whose actor was deselected or deleted.
    setSelectedSurfacesState((prev) => {
      const kept = nextSelectedSurfacesAfterActorChange(prev, nextIds, worldRef.current);
      const primary = kept[kept.length - 1] || null;
      setSelectedSurfaceState(primary);
      if (!kept.length) {
        runtimeRef.current?.sceneView?.setSurfaceSelection?.(null);
      }
      return kept;
    });
    // Re-validate geometry element selection against live ConvexBrush faces.
    // Use the live ref and sync now: a deferred updater runs after the click that
    // converted a Brush and painted the new face, and would clear that pick.
    let nextGeometry = nextGeometrySelectionAfterActorChange(
      geometrySelectionRef.current,
      nextIds,
      worldRef.current,
    );
    if (geometryLineageByActor) {
      nextGeometry = remappedGeometrySelection(nextGeometry, worldRef.current, geometryLineageByActor);
    } else if (geometrySelectionRef.current?.items?.length) {
      nextGeometry = remappedGeometrySelection(nextGeometry, worldRef.current, null);
    }
    geometrySelectionRef.current = nextGeometry;
    setGeometrySelectionState(nextGeometry);
    syncGeometrySelectionVisual(nextGeometry);
    bump();
  }, [bump, syncSelectionVisual, syncGeometrySelectionVisual]);

  const executeCommand = useCallback((command, options) => {
    // Block while Play is starting (isPlayActive) as well as while mode === 'play'.
    if (mode === 'play' || runtimeRef.current?.isPlayActive) return;
    historyRef.current.execute(command);
    afterWorldMutation(options);
    setStatus(command.label || 'Edited');
  }, [afterWorldMutation, mode, setStatus]);

  /** Record an already-applied command (scrub live preview → one undo entry). */
  const recordCommand = useCallback((command, options = {}) => {
    if (mode === 'play' || runtimeRef.current?.isPlayActive) return;
    historyRef.current.record(command);
    afterWorldMutation({ resync: false, ...options });
    setStatus(command.label || 'Edited');
  }, [afterWorldMutation, mode, setStatus]);

  return { afterWorldMutation, executeCommand, recordCommand };
}
