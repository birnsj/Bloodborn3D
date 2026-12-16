import { useCallback, useEffect } from 'react';
import { focusPaneOnSelection, syncActivePaneCamera } from './viewportRuntimeBridge.js';
import { goToActivePaneCameraBookmark, storeActivePaneCameraBookmark, syncLookFromCamera } from './cameraBookmarkActions.js';
import { resetAllViewportCameraViews, resetViewportCameraView } from './cameraViewReset.js';

// Focus-selection, camera bookmarks and camera-view reset, plus their window events. Moved verbatim out of
// Viewport.jsx.
export function useViewportCameraActions({
  runtimeRef,
  setStatus,
  selectedActorIds,
  world,
  executeCommand,
  orbitRef,
  viewportPrefsRef,
  flyModeRef,
  lookRef,
  editorSettingsRef,
  setViewportPrefs,
}) {
  const focusSelected = useCallback((paneId = null) => {
    const sceneView = runtimeRef.current?.sceneView;
    const controls = orbitRef.current;
    if (!sceneView || selectedActorIds.length === 0) return;

    flyModeRef.current = false;
    lookRef.current.active = false;
    lookRef.current.pointerId = null;

    const targetPaneId = paneId || viewportPrefsRef.current.activePaneId;
    const next = focusPaneOnSelection(
      sceneView,
      viewportPrefsRef.current,
      targetPaneId,
      selectedActorIds,
      controls,
    );
    setViewportPrefs(next);
    syncActivePaneCamera(sceneView, next, controls, {
      settings: editorSettingsRef.current,
      applyPose: true,
    });

    syncLookFromCamera(lookRef, sceneView.camera, controls);
  }, [runtimeRef, selectedActorIds, setViewportPrefs]);

  /** Ctrl+1–9 stores the active pane camera on the level; plain 1–9 restores it. */
  const storeCameraBookmark = useCallback((slot) => {
    storeActivePaneCameraBookmark({
      sceneView: runtimeRef.current?.sceneView, controls: orbitRef.current,
      prefs: viewportPrefsRef.current, slot, world, executeCommand,
    });
  }, [runtimeRef, world, executeCommand]);

  const goToCameraBookmark = useCallback((slot) => {
    goToActivePaneCameraBookmark({
      sceneView: runtimeRef.current?.sceneView, controls: orbitRef.current,
      prefs: viewportPrefsRef.current, slot, world, lookRef, flyModeRef,
      editorSettings: editorSettingsRef.current, setViewportPrefs, setStatus,
    });
  }, [runtimeRef, world, setStatus, setViewportPrefs]);

  /** Snap pane camera back to its mode’s resting orientation + default zoom. */
  const resetCameraView = useCallback((paneId = null) => {
    resetViewportCameraView({
      sceneView: runtimeRef.current?.sceneView,
      controls: orbitRef.current,
      prefs: viewportPrefsRef.current,
      paneId,
      lookRef,
      flyModeRef,
      editorSettings: editorSettingsRef.current,
      setViewportPrefs,
    });
  }, [runtimeRef, setViewportPrefs]);

  /** Reset every viewport pane to its camera-mode home pose + default zoom. */
  const resetAllCameraViews = useCallback(() => {
    resetAllViewportCameraViews({
      sceneView: runtimeRef.current?.sceneView,
      controls: orbitRef.current,
      prefs: viewportPrefsRef.current,
      lookRef,
      flyModeRef,
      editorSettings: editorSettingsRef.current,
      setViewportPrefs,
    });
  }, [runtimeRef, setViewportPrefs]);

  useEffect(() => {
    const onFocusEvent = () => focusSelected();
    window.addEventListener('bb:focus-selection', onFocusEvent);
    return () => window.removeEventListener('bb:focus-selection', onFocusEvent);
  }, [focusSelected]);

  useEffect(() => {
    const onResetAllViews = () => resetAllCameraViews();
    window.addEventListener('bb:reset-all-views', onResetAllViews);
    return () => window.removeEventListener('bb:reset-all-views', onResetAllViews);
  }, [resetAllCameraViews]);

  return { focusSelected, storeCameraBookmark, goToCameraBookmark, resetCameraView };
}
