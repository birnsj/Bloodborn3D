import { useEffect } from 'react';
import { viewScaleFactor } from '../layout/viewScale.js';
import { applyEditorViewportLook, configureOrbitForPane } from './viewportRuntimeBridge.js';
import { applyViewportShellSize } from './applyViewportShellSize.js';

// Pushes editor state (mode, UI scale, camera speeds, look, transform / pivot / gizmo options) into the
// runtime and orbit controls. Moved verbatim out of Viewport.jsx.
export function useViewportEditorSync({
  runtimeRef,
  mode,
  tool,
  snapSource,
  setSnapSource,
  selectedActorIds,
  world,
  transformMode,
  pivotEditMode,
  gizmoSpace,
  scaleHandleStyle,
  editorSettings,
  layout,
  viewportPrefs,
  setShellSize,
  shellRef,
  canvasRef,
  orbitRef,
  dragRef,
  viewportPrefsRef,
  shellSizeRef,
  flyModeRef,
  setViewportPrefs,
}) {
  useEffect(() => {
    if (orbitRef.current) {
      // Keep orbit suspended while free-flying (WASD owns the camera).
      orbitRef.current.enabled = mode === 'edit' && !dragRef.current && !flyModeRef.current;
    }
  }, [mode]);

  // Re-apply drawing-buffer density when UI scale / Play window preset changes,
  // and refresh Play camera aspect when entering Play (shell size often does not resize).
  useEffect(() => {
    const runtime = runtimeRef.current;
    const shell = shellRef.current;
    const canvas = canvasRef.current;
    if (!runtime || !shell) return;
    const width = shell.clientWidth;
    const height = shell.clientHeight;
    if (width <= 0 || height <= 0) return;
    const runtimeMode = runtime.mode === 'play' ? 'play' : 'edit';
    const sized = applyViewportShellSize({
      runtime,
      canvas,
      shellWidth: width,
      shellHeight: height,
      uiScale: viewScaleFactor(layout.uiScale),
      mode: runtimeMode,
      editorSettings,
      viewportPrefs: runtimeMode === 'play' ? null : viewportPrefsRef.current,
    });
    shellSizeRef.current = { width: sized.width, height: sized.height };
    setShellSize({ width: sized.width, height: sized.height });
  }, [
    layout.uiScale,
    mode,
    runtimeRef,
    editorSettings.playWindowPresetId,
    editorSettings.playWindowCustomWidth,
    editorSettings.playWindowCustomHeight,
  ]);

  useEffect(() => {
    const controls = orbitRef.current;
    if (!controls) return;
    const pane = viewportPrefsRef.current.panes.find(
      (p) => p.id === viewportPrefsRef.current.activePaneId,
    ) || viewportPrefsRef.current.panes[0];
    configureOrbitForPane(controls, pane, editorSettings);
  }, [
    editorSettings.cameraOrbitSpeed,
    editorSettings.cameraOrbitZoomSpeed,
    editorSettings.cameraOrbitPanSpeed,
    viewportPrefs.activePaneId,
    viewportPrefs.panes,
  ]);

  useEffect(() => {
    applyEditorViewportLook(runtimeRef.current, editorSettings);
  }, [
    runtimeRef,
    editorSettings.viewportBackground,
    editorSettings.viewportGridMajor,
    editorSettings.viewportGridMinor,
    editorSettings.viewportSelection,
    editorSettings.selectionOpacity,
    editorSettings.viewportSubtract,
    editorSettings.showSubtractVolumes,
    editorSettings.showSubtractEdges,
    editorSettings.subtractVolumeOpacity,
    editorSettings.showLightHelpers, editorSettings.lightIconSize, editorSettings.showSelectionBounds,
    editorSettings.gridExtentEditorUnits,
  ]);

  useEffect(() => {
    runtimeRef.current?.sceneView?.setPostProcessingPreview?.(
      viewportPrefs.postProcessingPreview !== false,
    );
  }, [runtimeRef, viewportPrefs.postProcessingPreview]);

  useEffect(() => {
    const onPreview = (e) => {
      const enabled = e?.detail?.enabled !== false;
      setViewportPrefs((prev) => ({ ...prev, postProcessingPreview: enabled }));
    };
    window.addEventListener('bb:post-processing-preview', onPreview);
    return () => window.removeEventListener('bb:post-processing-preview', onPreview);
  }, [setViewportPrefs]);

  useEffect(() => {
    runtimeRef.current?.setPlayLookOptions?.({
      sensitivityMul: editorSettings.playLookSensitivity,
      invertY: editorSettings.cameraInvertY,
    });
  }, [
    runtimeRef,
    editorSettings.playLookSensitivity,
    editorSettings.cameraInvertY,
  ]);

  useEffect(() => {
    runtimeRef.current?.sceneView?.setTransformMode?.(transformMode);
  }, [runtimeRef, transformMode]);

  useEffect(() => {
    runtimeRef.current?.sceneView?.setPivotEditMode?.(pivotEditMode);
  }, [runtimeRef, pivotEditMode]);

  useEffect(() => {
    runtimeRef.current?.sceneView?.setGizmoSpace?.(gizmoSpace);
  }, [runtimeRef, gizmoSpace]);

  useEffect(() => {
    runtimeRef.current?.sceneView?.setScaleHandleStyle?.(scaleHandleStyle);
  }, [runtimeRef, scaleHandleStyle]);

  useEffect(() => {
    const sceneView = runtimeRef.current?.sceneView;
    if (!sceneView) return;
    if (tool === 'snap' && snapSource?.world) {
      const refreshed = sceneView.refreshSnapSourceWorld?.(snapSource) || snapSource;
      if (sceneView.setSnapHelperSource) sceneView.setSnapHelperSource(refreshed);
      else sceneView.setSnapHelperPivot?.(refreshed.world);
    } else {
      sceneView.setSnapHelperSource?.(null);
      sceneView.setSnapHelperPivot?.(null);
      if (tool !== 'snap') sceneView.setSnapHelperOverlay?.(null);
    }
  }, [runtimeRef, tool, snapSource, world]);

  useEffect(() => {
    if (tool !== 'snap' || !snapSource?.actorId) return;
    if ((selectedActorIds || []).includes(snapSource.actorId)) return;
    setSnapSource?.(null);
  }, [tool, snapSource, selectedActorIds, setSnapSource]);
}
