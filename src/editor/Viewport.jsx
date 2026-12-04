import { useCallback, useEffect, useRef, useState } from 'react';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import * as THREE from 'three';
import { useEditor } from './EditorContext.jsx';
import { useEditorSettings } from './EditorSettingsContext.jsx';
import { useEditorDialogs } from '../ui/dialogs/EditorDialogContext.jsx';
import { useEditorContextMenu } from '../ui/contextMenu/EditorContextMenu.jsx';
import {
  snapToGrid,
  WALL_MODULE_SIZE,
} from '../core/units.js';
import { useAssetBrowser } from './assets/AssetBrowserContext.jsx';
import { CreationToolbar } from './creation/CreationToolbar.jsx';
import {
  computePlacePose,
  selectPlacementHit,
} from './creation/surfacePlacement.js';
import {
  commitCreatePlacement,
  previewSizeForPayload,
  previewBoundsForPayload,
} from './creation/commitCreatePlacement.js';
import { activateCreationTool } from './creation/activateCreationTool.js';
import {
  clampViewportPrefs,
  loadViewportPrefs,
  mergeViewportViewIntoPrefs,
  saveViewportPrefs,
  viewportViewFromPrefs,
} from './viewport/viewportPrefs.js';
import { useLayout } from './layout/LayoutContext.jsx';
import { useViewportScope } from './viewport/viewportScope.js';
import { viewScaleFactor } from './layout/viewScale.js';
import { ViewportLayout } from './viewport/ViewportLayout.jsx';
import {
  applyEditorViewportLook,
  buildViewportPanes,
  capturePanePoses,
  configureOrbitForPane,
  focusPaneOnSelection,
  resolvePointerInPanes,
  syncActivePaneCamera,
} from './viewport/viewportRuntimeBridge.js';
import {
  goToActivePaneCameraBookmark,
  storeActivePaneCameraBookmark,
  syncLookFromCamera,
} from './viewport/cameraBookmarkActions.js';
import {
  resetAllViewportCameraViews,
  resetViewportCameraView,
} from './viewport/cameraViewReset.js';
import { openViewportContextMenu } from './viewport/viewportContextMenu.js';
import { handleViewportKeyDown } from './viewport/viewportKeyboard.js';
import { createFlyCameraController } from './viewport/flyCameraController.js';
import { createCanvasDropHandlers } from './viewport/canvasDropHandlers.js';
import { createViewportPointerUp } from './viewport/viewportPointerUp.js';
import { createViewportPointerMove } from './viewport/viewportPointerMove.js';
import { handleGeometryPointerDown } from './viewport/viewportGeometryPointerDown.js';
import { isAdditiveSelectEvent } from './viewport/selectionModifiers.js';
import { handleGizmoPointerDown } from './viewport/viewportGizmoPointerDown.js';
import { createDualElevateState } from './viewport/dualButtonElevate.js';
import { buildMeasureOverlay, pickMeasurePoint } from './viewport/measureTool.js';
import { applyViewportShellSize } from './viewport/applyViewportShellSize.js';
import {
  PlayViewportChrome,
  playViewportShellClass,
} from './viewport/PlayViewportChrome.jsx';

export function Viewport() {
  const shellRef = useRef(null);
  const canvasRef = useRef(null);
  const orbitRef = useRef(null);
  const dragRef = useRef(null);
  // A nested viewport (sky scene) keeps its own prefs key and stays out of the Level editor's layout.
  const viewportScope = useViewportScope();
  // Read once: a viewport's scope does not change while it is mounted.
  const [viewportStorageKey] = useState(viewportScope.storageKey);
  const viewportPrefsRef = useRef(loadViewportPrefs(viewportScope.storageKey));
  const shellSizeRef = useRef({ width: 1, height: 1 });
  const persistTimerRef = useRef(0);
  const [viewportPrefs, setViewportPrefsState] = useState(() => viewportPrefsRef.current);
  const [shellSize, setShellSize] = useState({ width: 1, height: 1 });
  const [marqueeScreen, setMarqueeScreen] = useState(null);
  /** Middle-mouse measuring tape overlay (shell-local CSS px). */
  const [measureScreen, setMeasureScreen] = useState(null);
  /** Active toolbar/asset surface placement (preview only until commit). */
  const placeSessionRef = useRef(null);
  /** MMB measure or Shift+MMB pan session. */
  const mmbSessionRef = useRef(null);
  /** Edit-mode perspective: Ctrl+move orbits; Alt+duplicate; RMB look; LMB+RMB move; WASD fly. */
  const flyKeysRef = useRef(new Set());
  const flyModeRef = useRef(false);
  /** Perspective: hold Ctrl and move the mouse to orbit (no mouse button). */
  const ctrlOrbitHeldRef = useRef(false);
  /** Plain RMB drag freelook (perspective only; not while Ctrl orbits). */
  const rmbLookHeldRef = useRef(false);
  /** Distinguishes short RMB click (context menu) from drag look/orbit. */
  const rmbGestureRef = useRef(null);
  /** LMB+RMB drag translates without turning (perspective). Shared with LMB pick path. */
  const dualElevateRef = useRef(createDualElevateState());
  const openViewportContextMenuRef = useRef(() => {});
  const lookRef = useRef({
    active: false,
    pointerId: null,
    lastX: 0,
    lastY: 0,
    yaw: 0,
    pitch: 0,
    distance: 6,
  });
  /** Live editor camera prefs (read by orbit setup / freelook handlers). */
  const editorSettingsRef = useRef(null);

  const {
    attachCanvas,
    runtimeRef,
    mode,
    tool,
    setTool,
    setSelectedSurface,
    setAlignReferenceSurface,
    alignReferenceSurface,
    alignSurfaceToReference,
    setStatus,
    transformMode,
    pivotEditMode,
    setPivotEditMode,
    gizmoSpace,
    scaleHandleStyle,
    setTransformMode,
    cycleScaleTransform,
    commitPivotChanges,
    selectActor,
    selectAllActors,
    deselectAllActors,
    cycleGridSize,
    toggleGridSnap,
    selectedActorIds,
    world,
    gridSize,
    gridSnap,
    createBrushAtBounds,
    previewActorPositions,
    previewActorLocalTransforms,
    previewBrushGeometry,
    commitTransforms,
    commitBrushGeometry,
    geometryMode,
    geometrySelection,
    setGeometrySelection,
    beginFaceMoveDrag,
    previewFaceMove,
    commitFaceMove,
    cancelFaceMove,
    clipSession,
    cancelClipSession,
    addClipPoint,
    commitClipSession,
    deleteSelected,
    duplicateSelected,
    renameSelected,
    setSelectedActorFlags,
    undo,
    redo,
    executeCommand,
    stop,
    saveLevel,
    saveAll,
    placeMeshAsset,
    placePrefabAsset,
    placeLight,
    placeEnvironment,
    placePrimitiveMesh,
    placePlayerSpawn,
    createCell, createFolderFromSelection, addStarterLightingRig,
    reparentSelected,
    createPrefabFromSelection,
    unpackSelectedPrefab,
    assignSelectedSurfaceMaterial,
    assignSelectedSurfaceUv,
    resetSelectedSurfaceUv,
    fitSelectedSurfaceUv,
    getSelectedSurfaceMaterialId,
    applySelectedMaterialToBrush,
    convertActorToConvexBrush,
    updateSelectedLight,
  } = useEditor();
  const { settings: editorSettings } = useEditorSettings();
  const { layout, setViewportView } = useLayout();
  const { dragMime, registry, materialDefs, getLensflareDefinition } = useAssetBrowser();
  const { prompt, confirm, alert } = useEditorDialogs();
  const { openContextMenu } = useEditorContextMenu();

  editorSettingsRef.current = editorSettings;

  const setViewportPrefs = useCallback((next) => {
    const prev = viewportPrefsRef.current;
    const clamped = clampViewportPrefs(
      typeof next === 'function' ? next(prev) : next,
    );
    viewportPrefsRef.current = clamped;
    setViewportPrefsState(clamped);
    // Only push layout chrome (single/multi) — ignore freelook pose churn.
    const prevView = viewportViewFromPrefs(prev);
    const nextView = viewportViewFromPrefs(clamped);
    if (!viewportScope.isolated && JSON.stringify(prevView) !== JSON.stringify(nextView)) {
      setViewportView(nextView);
    }
    // Tutorials verify Cam / layout — notify when those change (poses alone do not).
    const prevCam = prev.panes?.find((p) => p.id === prev.activePaneId)?.cameraMode;
    const nextCam = clamped.panes?.find((p) => p.id === clamped.activePaneId)?.cameraMode;
    if (
      prev.layoutMode !== clamped.layoutMode
      || prevCam !== nextCam
      || prev.activePaneId !== clamped.activePaneId
    ) {
      window.dispatchEvent(new CustomEvent('bb:viewport-prefs', {
        detail: {
          layoutMode: clamped.layoutMode,
          cameraMode: nextCam,
          activePaneId: clamped.activePaneId,
        },
      }));
    }
    if (persistTimerRef.current) clearTimeout(persistTimerRef.current);
    persistTimerRef.current = setTimeout(() => {
      saveViewportPrefs(viewportPrefsRef.current, viewportScope.storageKey);
    }, 200);
  }, [setViewportView, viewportScope]);
  /** Mount-once OrbitControls effect reads this so RMB can activate the pane under the cursor. */
  const setViewportPrefsRef = useRef(setViewportPrefs);
  setViewportPrefsRef.current = setViewportPrefs;

  // Session / named-layout viewport chrome → live prefs (poses preserved).
  useEffect(() => {
    // A nested viewport keeps its own pane layout; it must not take the Level editor's session view.
    if (viewportScope.isolated) return undefined;
    const applyView = (view) => {
      const merged = mergeViewportViewIntoPrefs(viewportPrefsRef.current, view);
      viewportPrefsRef.current = merged;
      setViewportPrefsState(merged);
      saveViewportPrefs(merged, viewportScope.storageKey);
    };
    applyView(layout.viewportView);
    const onApplyView = (e) => applyView(e.detail);
    window.addEventListener('bb:apply-viewport-view', onApplyView);
    return () => window.removeEventListener('bb:apply-viewport-view', onApplyView);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- mount + named-layout events only
  }, []);

  // Editor Settings → apply display mode to every pane.
  useEffect(() => {
    const onDisplay = (e) => {
      const mode = e?.detail;
      if (typeof mode !== 'string') return;
      setViewportPrefs((prev) => ({
        ...prev,
        panes: prev.panes.map((pane) => ({ ...pane, displayMode: mode })),
      }));
    };
    window.addEventListener('bb:set-all-display-modes', onDisplay);
    return () => window.removeEventListener('bb:set-all-display-modes', onDisplay);
  }, [setViewportPrefs]);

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
        { placement, gridSize, gridSnap, lightLift: payload?.placeKind === 'light' ? 40 : 0 },
      );
      return { ...pose, candidates: [], index: 0 };
    }
    const halfHeight = payload?.placeKind === 'spawn' ? 0 : 0;
    const pose = computePlacePose(hit, {
      placement,
      gridSize,
      gridSnap,
      halfHeight,
      lightLift: payload?.placeKind === 'light' && placement === 'upright' ? 40 : 0,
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
    });
  }, [runtimeRef, gridSize, gridSnap]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const shell = shellRef.current;
    if (!canvas || !shell) return undefined;

    const runtime = attachCanvas(canvas);
    // Seed pane cameras from persisted prefs, then bind OrbitControls to active pane.
    {
      const vp = viewportPrefsRef.current;
      for (const pane of vp.panes) {
        runtime.sceneView.ensurePaneCamera(pane.id, pane.cameraMode, pane);
      }
    }
    const camera = syncActivePaneCamera(runtime.sceneView, viewportPrefsRef.current)
      || runtime.sceneView.camera;
    const controls = new OrbitControls(camera, canvas);
    {
      const prefs = editorSettingsRef.current;
      // Invert vertical orbit by flipping phi deltas when the setting is on.
      const baseRotateUp = controls._rotateUp.bind(controls);
      controls._rotateUp = (angle) => {
        const invert = editorSettingsRef.current?.cameraInvertY;
        baseRotateUp(invert ? -angle : angle);
      };
      applyEditorViewportLook(runtime, prefs);
      runtime.setPlayLookOptions?.({
        sensitivityMul: prefs?.playLookSensitivity ?? 1,
        invertY: Boolean(prefs?.cameraInvertY),
      });
    }
    {
      const active = viewportPrefsRef.current.panes.find(
        (p) => p.id === viewportPrefsRef.current.activePaneId,
      );
      if (active?.target) controls.target.set(...active.target);
      else controls.target.set(0, 1.5, 0);
      syncActivePaneCamera(runtime.sceneView, viewportPrefsRef.current, controls, {
        settings: editorSettingsRef.current,
      });
    }
    controls.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN };
    controls.update();
    orbitRef.current = controls;
    flyModeRef.current = false;

    const fly = createFlyCameraController({
      runtime,
      controls,
      canvas,
      shell,
      flyKeysRef,
      flyModeRef,
      lookRef,
      ctrlOrbitHeldRef,
      rmbLookHeldRef,
      rmbGestureRef,
      dualElevateRef,
      dragRef,
      viewportPrefsRef,
      shellSizeRef,
      editorSettingsRef,
      setViewportPrefsRef,
      openViewportContextMenuRef,
      setMarqueeScreen,
    });
    const {
      onFlyKeyDown,
      onFlyKeyUp,
      onFlyBlur,
      onFlyVisibility,
      onLookPointerDown,
      onLookPointerMove,
      onLookPointerUp,
      onContextMenu,
    } = fly;

    const applySize = () => {
      // Layout CSS px (pre-transform). Pixel ratio is boosted by UI scale so the
      // WebGL buffer matches the on-screen size after EditorShell's CSS scale.
      // Use runtime.mode so an external Play popup does not letterbox the editor.
      const width = shell.clientWidth;
      const height = shell.clientHeight;
      const uiScale = viewScaleFactor(layout.uiScale);
      if (width > 0 && height > 0) {
        const sized = applyViewportShellSize({
          runtime,
          canvas,
          shellWidth: width,
          shellHeight: height,
          uiScale,
          mode: runtime.mode,
          editorSettings: editorSettingsRef.current || {},
          viewportPrefs: viewportPrefsRef.current,
        });
        shellSizeRef.current = { width: sized.width, height: sized.height };
        setShellSize({ width: sized.width, height: sized.height });
      }
    };
    applySize();
    const ro = new ResizeObserver(() => applySize());
    ro.observe(shell);
    const sizeRaf = requestAnimationFrame(applySize);

    window.addEventListener('keydown', onFlyKeyDown);
    window.addEventListener('keyup', onFlyKeyUp);
    window.addEventListener('blur', onFlyBlur);
    document.addEventListener('visibilitychange', onFlyVisibility);
    canvas.addEventListener('pointerdown', onLookPointerDown);
    window.addEventListener('pointermove', onLookPointerMove);
    window.addEventListener('pointerup', onLookPointerUp);
    window.addEventListener('pointercancel', onLookPointerUp);
    canvas.addEventListener('contextmenu', onContextMenu);

    // ~4.5 m/s feel in editor units (100 eu = 1 m); Shift boosts. Speeds come from settings.
    // Run on the runtime frame *before* render so WASD move is not one frame behind look.
    // Rebuild scissor panes only when layout size/prefs change — not every fly tick (GC hitch).
    let paneCacheKey = '';
    runtime.setBeforeFrame((dt) => {
      if (runtime.mode === 'edit' && orbitRef.current) {
        fly.stepCamera(dt);

        const { width, height } = shellSizeRef.current;
        const prefs = viewportPrefsRef.current;
        const key = `${width}x${height}:${prefs.layoutMode}:${prefs.activePaneId}:${prefs.panes.map((p) => `${p.id}:${p.cameraMode}:${p.displayMode}`).join('|')}`;
        if (key !== paneCacheKey) {
          paneCacheKey = key;
          runtime.setViewportPanes(
            buildViewportPanes(prefs, width, height, runtime.sceneView),
          );
        }
        // ViewHelper axis clicks orbit around the same focus as OrbitControls.
        if (controls?.target) {
          runtime.sceneView.setViewHelperCenter?.(controls.target);
        }
      } else {
        paneCacheKey = '';
        runtime.setViewportPanes(null);
      }
    });

    return () => {
      runtime.setBeforeFrame(null);
      cancelAnimationFrame(sizeRaf);
      ro.disconnect();
      window.removeEventListener('keydown', onFlyKeyDown);
      window.removeEventListener('keyup', onFlyKeyUp);
      window.removeEventListener('blur', onFlyBlur);
      document.removeEventListener('visibilitychange', onFlyVisibility);
      canvas.removeEventListener('pointerdown', onLookPointerDown);
      window.removeEventListener('pointermove', onLookPointerMove);
      window.removeEventListener('pointerup', onLookPointerUp);
      window.removeEventListener('pointercancel', onLookPointerUp);
      canvas.removeEventListener('contextmenu', onContextMenu);
      if (persistTimerRef.current) clearTimeout(persistTimerRef.current);
      saveViewportPrefs(capturePanePoses(
        viewportPrefsRef.current,
        runtime.sceneView,
        controls.target,
      ), viewportStorageKey);
      controls.dispose();
      runtime.dispose();
      orbitRef.current = null;
      flyKeysRef.current.clear();
      flyModeRef.current = false;
      lookRef.current.active = false;
    };
  }, [attachCanvas, viewportStorageKey]);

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
    editorSettings.subtractVolumeOpacity,
    editorSettings.showLightHelpers, editorSettings.lightIconSize, editorSettings.showSelectionBounds,
    editorSettings.showGrid,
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

  useEffect(() => {
    const onKeyDown = (e) => handleViewportKeyDown(e, {
      mode,
      tool,
      world,
      selectedActorIds,
      runtimeRef,
      placeSessionRef,
      dragRef,
      clipSession,
      pivotEditMode,
      stop,
      cancelClipSession,
      commitClipSession,
      cancelFaceMove,
      clearPlacementSession,
      resolveSurfacePose,
      updatePlacementPreview,
      setPivotEditMode,
      setStatus,
      setAlignReferenceSurface,
      setSelectedSurface,
      setTool,
      setGeometrySelection,
      setTransformMode,
      cycleScaleTransform,
      cycleGridSize,
      toggleGridSnap,
      focusSelected,
      storeCameraBookmark,
      goToCameraBookmark,
      deselectAllActors,
      selectAllActors,
      duplicateSelected,
      deleteSelected,
      saveLevel,
      saveAll,
      undo,
      redo,
    });
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    mode,
    tool,
    runtimeRef,
    undo,
    redo,
    duplicateSelected,
    deleteSelected,
    selectAllActors,
    deselectAllActors,
    cycleGridSize,
    toggleGridSnap,
    setTransformMode,
    cycleScaleTransform,
    setTool,
    setSelectedSurface,
    setAlignReferenceSurface,
    setGeometrySelection,
    cancelFaceMove,
    clipSession,
    cancelClipSession,
    commitClipSession,
    saveLevel,
    saveAll,
    stop,
    clearPlacementSession,
    resolveSurfacePose,
    updatePlacementPreview,
    focusSelected,
    setStatus,
    pivotEditMode,
    setPivotEditMode,
    world,
    selectedActorIds,
    storeCameraBookmark,
    goToCameraBookmark,
  ]);

  const pointerNorm = (e, { activate = true } = {}) => {
    const shell = shellRef.current;
    const shellRect = shell?.getBoundingClientRect?.() || canvasRef.current?.getBoundingClientRect();
    const { width, height } = shellSizeRef.current;
    const hit = resolvePointerInPanes(
      viewportPrefsRef.current,
      width,
      height,
      e.clientX,
      e.clientY,
      shellRect,
    );
    if (activate && hit.paneId && hit.paneId !== viewportPrefsRef.current.activePaneId) {
      const next = { ...viewportPrefsRef.current, activePaneId: hit.paneId };
      setViewportPrefs(next);
      syncActivePaneCamera(runtimeRef.current?.sceneView, next, orbitRef.current, {
        flying: flyModeRef.current,
        settings: editorSettingsRef.current,
      });
    }
    const sceneView = runtimeRef.current?.sceneView;
    const camera = sceneView?.getPaneCamera?.(hit.paneId) || sceneView?.camera;
    return {
      nx: hit.nx,
      ny: hit.ny,
      paneId: hit.paneId,
      paneRect: hit.rect,
      localX: hit.localX,
      localY: hit.localY,
      camera,
      rect: shellRect,
    };
  };

  const activePaneCameraMode = () => {
    const p = viewportPrefsRef.current;
    return p.panes.find((x) => x.id === p.activePaneId)?.cameraMode || 'perspective';
  };

  openViewportContextMenuRef.current = (clientX, clientY) => openViewportContextMenu(clientX, clientY, {
    mode,
    runtimeRef,
    world,
    pointerNorm,
    selectedActorIds,
    materialDefs,
    selectActor,
    setSelectedSurface,
    getSelectedSurfaceMaterialId,
    fitSelectedSurfaceUv,
    assignSelectedSurfaceUv,
    resetSelectedSurfaceUv,
    setStatus,
    openContextMenu,
    prompt,
    confirm,
    renameSelected,
    duplicateSelected,
    setSelectedActorFlags,
    reparentSelected,
    createCell, createFolderFromSelection,
    createPrefabFromSelection,
    unpackSelectedPrefab,
    deleteSelected,
    deselectAllActors,
  });

  // Live state handed to the extracted press handlers (rebuilt every render, like a closure).
  const pointerDownCtx = {
    world,
    runtimeRef,
    orbitRef,
    dragRef,
    selectedActorIds,
    geometryMode,
    geometrySelection,
    pivotEditMode,
    activePaneCameraMode,
    beginFaceMoveDrag,
    convertActorToConvexBrush,
    duplicateSelected,
    selectActor,
    setGeometrySelection,
    setStatus,
  };

  const onPointerDown = (e) => {
    // LMB / MMB / RMB all activate the pane under the cursor (overlays are
    // pointer-events:none, so this canvas handler owns multi-view focus).
    if (e.button === 0 || e.button === 1 || e.button === 2) {
      pointerNorm(e, { activate: true });
    }

    if (mode !== 'edit' || !runtimeRef.current || !world) return;

    // Middle-mouse: measure (hold) · Shift+middle-mouse: pan.
    if (e.button === 1) {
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
      return;
    }

    if (e.button !== 0) return;
    // LMB+RMB elevate / RMB freelook owns the pointer — skip pick / marquee.
    if (rmbLookHeldRef.current || dualElevateRef.current.active) return;

    // Armed click-to-place from creation toolbar (lights, spawn, cell, assets).
    if (placeSessionRef.current?.armed) {
      void commitArmedPlacement(e);
      return;
    }

    const { nx, ny, camera, localX, localY, paneId, paneRect } = pointerNorm(e, { activate: false });
    const sceneView = runtimeRef.current.sceneView;
    const cam = camera || sceneView.camera;
    const pick = { nx, ny, cam, localX, localY, sceneView };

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
        return;
      }
    }

    // Create tools: start footprint drag on construction plane
    if (tool === 'box' || tool === 'wall' || tool === 'floor' || tool === 'ceiling' || tool === 'ramp' || tool === 'stair' || tool === 'column' || tool === 'arch' || tool === 'archRoman' || tool === 'archGothic' || tool === 'curvedWall' || tool === 'subtract') {
      const point = sceneView.pickConstructionPoint(nx, ny, 0, cam);
      if (!point) return;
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
      return;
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
      return;
    }

    // Geometry Face / Edge / Vertex mode — gizmo moves elements; click picks.
    if (
      tool === 'geometry'
      && (geometryMode === 'face' || geometryMode === 'edge' || geometryMode === 'vertex')
    ) {
      handleGeometryPointerDown(e, pointerDownCtx, pick);
      return;
    }

    // Gizmo first
    if (handleGizmoPointerDown(e, pointerDownCtx, pick)) return;

    // Surface Selection mode — pick semantic surfaces without replacing actor select tool.
    if (tool === 'surface') {
      const hit = sceneView.pickSurface?.(nx, ny, cam);
      if (hit) {
        selectActor(hit.actorId, { additive: false });
        setSelectedSurface({ actorId: hit.actorId, surfaceId: hit.surfaceId });
        setStatus(`Surface ${hit.surfaceId} on ${hit.componentType}`);
      } else {
        setSelectedSurface(null);
        selectActor(null);
      }
      return;
    }

    // Align to Neighbor — first click reference, second click target.
    if (tool === 'align') {
      const hit = sceneView.pickSurface?.(nx, ny, cam);
      if (!hit) {
        setStatus('Align: click a surface (Esc cancels).');
        return;
      }
      const picked = { actorId: hit.actorId, surfaceId: hit.surfaceId };
      selectActor(hit.actorId, { additive: false });
      setSelectedSurface(picked);
      if (!alignReferenceSurface) {
        setAlignReferenceSurface(picked);
        setStatus(`Align reference: ${hit.surfaceId} — click target surface.`);
        return;
      }
      const result = alignSurfaceToReference(picked);
      if (!result.ok) {
        setStatus(result.reason || 'Align failed.');
      }
      return;
    }

    // Actor pick / multi-select — empty space starts marquee.
    setSelectedSurface(null);
    const actorId = sceneView.pickActorId(nx, ny, cam);
    if (actorId) {
      selectActor(actorId, { additive: isAdditiveSelectEvent(e) });
      return;
    }
    dragRef.current = {
      type: 'marquee',
      mode: 'actor',
      startNdc: { x: nx, y: ny },
      startLocal: { x: localX, y: localY },
      additive: isAdditiveSelectEvent(e),
      camera: cam,
    };
    if (orbitRef.current) orbitRef.current.enabled = false;
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const updateCreatePreview = (drag) => {
    if (!runtimeRef.current || !drag) return;
    // Match createBrushAtBounds / factory inputs so the ghost equals the placed object.
    const min = {
      x: Math.min(drag.start.x, drag.current.x),
      y: 0,
      z: Math.min(drag.start.z, drag.current.z),
    };
    const max = {
      x: Math.max(drag.start.x, drag.current.x),
      y: drag.kind === 'box' || drag.kind === 'subtract'
        ? gridSize
        : drag.kind === 'ceiling'
          ? WALL_MODULE_SIZE
          : 0,
      z: Math.max(drag.start.z, drag.current.z),
    };
    if (max.x === min.x) max.x = min.x + gridSize;
    if (max.z === min.z) max.z = min.z + gridSize;
    runtimeRef.current.sceneView.setCreatePreview({
      min,
      max,
      kind: drag.kind,
      gridSize,
      operation: drag.kind === 'subtract' ? 'subtract' : 'add',
    });
  };

  const onPointerMove = createViewportPointerMove({
    world,
    gridSize,
    gridSnap,
    gizmoSpace,
    selectedActorIds,
    runtimeRef,
    orbitRef,
    dragRef,
    mmbSessionRef,
    shellSizeRef,
    editorSettingsRef,
    pointerNorm,
    updateCreatePreview,
    setMeasureScreen,
    setMarqueeScreen,
    setStatus,
    previewActorPositions,
    previewActorLocalTransforms,
    previewFaceMove,
    previewBrushGeometry,
  });

  const onActivateCreationTool = (toolDef) => activateCreationTool(toolDef, {
    mode, world, gridSize, confirm, alert, addStarterLightingRig, setTool, placeSessionRef,
  });

  const commitArmedPlacement = async (e) => {
    const session = placeSessionRef.current;
    if (!session?.armed || !runtimeRef.current) return false;
    const { nx, ny, camera } = pointerNorm(e);
    const pose = resolveSurfacePose(
      nx,
      ny,
      session.payload,
      session.candidateIndex || 0,
      camera,
    );
    clearPlacementSession();
    if (!pose.valid) return true;
    await commitCreatePlacement(session.payload, pose, {
      createBrushAtBounds,
      placeLight,
      placeEnvironment,
      placePrimitiveMesh,
      placePlayerSpawn,
      createCell,
      placeMeshAsset,
      placePrefabAsset,
      prompt,
      gridSize,
      gridSnap,
    });
    setTool('select');
    return true;
  };

  const onPointerUp = createViewportPointerUp({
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
  });

  const { onCanvasDragOver, onCanvasDrop, onCanvasDragLeave } = createCanvasDropHandlers({
    mode,
    dragMime,
    registry,
    world,
    gridSize,
    gridSnap,
    runtimeRef,
    placeSessionRef,
    selectedActorIds,
    pointerNorm,
    clearPlacementSession,
    resolveSurfacePose,
    updatePlacementPreview,
    setTool,
    setStatus,
    selectActor,
    setSelectedSurface,
    assignSelectedSurfaceMaterial,
    applySelectedMaterialToBrush,
    getLensflareDefinition,
    updateSelectedLight,
    createBrushAtBounds,
    placeLight,
    placeEnvironment,
    placePrimitiveMesh,
    placePlayerSpawn,
    createCell,
    placeMeshAsset,
    placePrefabAsset,
    prompt,
  });

  // Rebind OrbitControls + scissor panes when layout / active pane / camera mode changes.
  // Play uses a single full-bleed FPS camera — clear multi-pane scissors.
  useEffect(() => {
    const runtime = runtimeRef.current;
    if (!runtime?.sceneView) return;
    if (mode === 'play') {
      runtime.setViewportPanes(null);
      return;
    }
    syncActivePaneCamera(runtime.sceneView, viewportPrefs, orbitRef.current, {
      flying: flyModeRef.current,
      settings: editorSettingsRef.current,
    });
    // configureOrbitForPane resets RMB — keep perspective RIGHT disabled (Ctrl+move orbits).
    if (orbitRef.current && !flyModeRef.current && mode === 'edit') {
      const pane = viewportPrefs.panes.find((p) => p.id === viewportPrefs.activePaneId);
      const camMode = pane?.cameraMode || 'perspective';
      if (camMode === 'perspective') {
        orbitRef.current.mouseButtons.RIGHT = -1;
      }
    }
    const { width, height } = shellSizeRef.current;
    runtime.setViewportPanes(
      buildViewportPanes(viewportPrefs, width, height, runtime.sceneView),
    );
  }, [runtimeRef, viewportPrefs, mode]);

  const togglePaneMaximize = useCallback(() => {
    const prefs = viewportPrefsRef.current;
    if (prefs.maximizedPaneId) {
      const restore = prefs.maximizeRestore || {};
      setViewportPrefs({
        ...prefs,
        maximizedPaneId: null,
        maximizeRestore: null,
        layoutMode: restore.layoutMode || prefs.layoutMode,
        splitX: restore.splitX ?? prefs.splitX,
        splitY: restore.splitY ?? prefs.splitY,
        splitY2: restore.splitY2 ?? prefs.splitY2,
      });
      return;
    }
    if (prefs.layoutMode === 'single') return;
    const paneId = prefs.activePaneId || prefs.panes[0]?.id;
    if (!paneId) return;
    setViewportPrefs({
      ...prefs,
      maximizedPaneId: paneId,
      maximizeRestore: {
        layoutMode: prefs.layoutMode,
        splitX: prefs.splitX,
        splitY: prefs.splitY,
        splitY2: prefs.splitY2,
      },
    });
  }, [setViewportPrefs]);

  useEffect(() => {
    const onToggle = () => togglePaneMaximize();
    window.addEventListener('bb:toggle-pane-maximize', onToggle);
    return () => window.removeEventListener('bb:toggle-pane-maximize', onToggle);
  }, [togglePaneMaximize]);

  // Harness / debug bridge for Phase 2F.6 acceptance.
  useEffect(() => {
    // Only the Level viewport publishes this slot: the autosave reads it and would take a nested view.
    if (viewportScope.isolated) return undefined;
    window.__bloodboundViewport = {
      getPrefs: () => ({ ...viewportPrefsRef.current }),
      setPrefs: (partial) => {
        setViewportPrefs({ ...viewportPrefsRef.current, ...partial });
      },
      getRuntime: () => runtimeRef.current,
      getShellSize: () => ({ ...shellSizeRef.current }),
      focusSelected: () => focusSelected(),
      /** Academy Tour / harness: rotate like RMB orbit (radians). */
      orbitCamera: ({ azimuth = 0, polar = 0 } = {}) => {
        const controls = orbitRef.current;
        if (!controls) return false;
        if (azimuth && typeof controls._rotateLeft === 'function') {
          controls._rotateLeft(azimuth);
        }
        if (polar && typeof controls._rotateUp === 'function') {
          controls._rotateUp(polar);
        }
        controls.update();
        return true;
      },
      measureFrameTimes: async (seconds = 0.4, {
        warmupFrames = 12,
        // Automation / background tabs often inject ~500–1000ms rAF gaps.
        // Discard those so median FPS reflects render cost, not focus stalls.
        stallMs = 120,
        settleStableFrames = 6,
        minSamples = 20,
      } = {}) => {
        const waitFrame = () => new Promise((r) => requestAnimationFrame(r));

        // Warm-up: discard early frames (shader compile, layout settle).
        for (let i = 0; i < warmupFrames; i += 1) {
          await waitFrame();
        }

        // Wait until rAF is healthy before the timed sample window.
        // Cap settle attempts tightly — background tabs throttle to ~1 FPS and
        // must not block the acceptance harness for minutes.
        let stable = 0;
        let last = performance.now();
        let settleGuard = 0;
        const settleCap = Math.max(settleStableFrames * 4, 24);
        while (stable < settleStableFrames && settleGuard < settleCap) {
          await waitFrame();
          const now = performance.now();
          const dt = now - last;
          last = now;
          settleGuard += 1;
          if (dt <= stallMs) stable += 1;
          else stable = 0;
        }

        const times = [];
        let discardedStalls = 0;
        last = performance.now();
        const end = last + seconds * 1000;
        const hardDeadline = performance.now() + Math.max(seconds * 1000, 1500) + 4000;
        // Keep sampling until the window ends *and* we have enough non-stall frames.
        while (performance.now() < end || times.length < minSamples) {
          if (performance.now() > hardDeadline) break;
          await waitFrame();
          const now = performance.now();
          const dt = now - last;
          last = now;
          if (dt > stallMs) {
            discardedStalls += 1;
            // Cap runaway waits if the tab stays throttled.
            if (discardedStalls > 12 && times.length === 0) break;
            continue;
          }
          times.push(dt);
          if (times.length >= minSamples && performance.now() >= end) break;
          // Hard cap so a throttled tab cannot spin forever.
          if (times.length + discardedStalls > 120) break;
        }
        const sorted = [...times].sort((a, b) => a - b);
        const avgMs = times.length
          ? times.reduce((a, b) => a + b, 0) / times.length
          : 0;
        const pct = (p) => {
          if (!sorted.length) return 0;
          const idx = Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length));
          return sorted[idx];
        };
        const medianMs = sorted.length
          ? (sorted.length % 2
            ? sorted[(sorted.length - 1) / 2]
            : (sorted[sorted.length / 2 - 1] + sorted[sorted.length / 2]) / 2)
          : 0;
        return {
          samples: times.length,
          discardedStalls,
          avgFrameMs: +avgMs.toFixed(2),
          medianFrameMs: +medianMs.toFixed(2),
          p95FrameMs: +pct(95).toFixed(2),
          minFrameMs: sorted.length ? +sorted[0].toFixed(2) : 0,
          maxFrameMs: sorted.length ? +sorted[sorted.length - 1].toFixed(2) : 0,
          avgFps: avgMs > 0 ? +(1000 / avgMs).toFixed(1) : 0,
          medianFps: medianMs > 0 ? +(1000 / medianMs).toFixed(1) : 0,
        };
      },
      /**
       * Snapshot renderer.info after an explicit info.reset() + one render.
       * Without reset, drawCalls/triangles accumulate across shadow/PP/depth passes
       * and prior frames — do not treat raw info as a single-pass cost.
       */
      measureGpuSnapshot: async ({ layoutMode = null } = {}) => {
        const rt = runtimeRef.current;
        const sv = rt?.sceneView;
        const renderer = sv?.renderer;
        if (!renderer?.info) return null;
        if (layoutMode && typeof window.__bloodboundViewport?.setPrefs === 'function') {
          window.__bloodboundViewport.setPrefs({ layoutMode });
          await new Promise((r) => requestAnimationFrame(r));
          await new Promise((r) => requestAnimationFrame(r));
        }
        renderer.info.reset();
        const t0 = performance.now();
        if (rt.viewportPanes?.length && sv.renderViewports) {
          sv.renderViewports(rt.viewportPanes);
        } else {
          sv.render?.(sv.camera);
        }
        if (renderer.getContext?.()?.finish) {
          try { renderer.getContext().finish(); } catch { /* ignore */ }
        }
        const cpuMs = +(performance.now() - t0).toFixed(2);
        const r = renderer.info.render;
        return {
          cpuSubmitMs: cpuMs,
          drawCalls: r.calls,
          triangles: r.triangles,
          points: r.points,
          lines: r.lines,
          geometries: renderer.info.memory?.geometries ?? null,
          textures: renderer.info.memory?.textures ?? null,
          paneCount: rt.viewportPanes?.length || 1,
          dpr: renderer.getPixelRatio?.() ?? null,
          size: sv._size ? { ...sv._size } : null,
        };
      },
    };
    return () => {
      delete window.__bloodboundViewport;
    };
  }, [setViewportPrefs, focusSelected, runtimeRef, viewportScope]);

  return (
    <div
      className={playViewportShellClass(
        shellSize.width,
        shellSize.height,
        editorSettings,
        mode,
      )}
      ref={shellRef}
    >
      {mode === 'edit' ? (
        <CreationToolbar
          viewportRef={shellRef}
          disabled={false}
          onActivateTool={onActivateCreationTool}
          onToolDragStart={(payload) => {
            if (payload?.action === 'command') return;
            placeSessionRef.current = {
              payload,
              dragging: true,
              candidateIndex: 0,
            };
            // Keep the active create tool in sync so a failed HTML5 drop
            // still footprint-drags the intended kind (not a prior Subtract).
            if (payload?.action === 'mode' && payload.tool) {
              setTool(payload.tool);
            }
          }}
          onToolDragEnd={() => {
            // Drop handler clears; if cancelled, clear preview.
            if (placeSessionRef.current?.dragging) {
              clearPlacementSession();
            }
          }}
        />
      ) : null}
      <canvas
        ref={canvasRef}
        className="bb-viewport-canvas"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onDragOver={onCanvasDragOver}
        onDragLeave={onCanvasDragLeave}
        onDrop={onCanvasDrop}
      />
      {mode === 'edit' ? (
        <ViewportLayout
          prefs={viewportPrefs}
          shellWidth={shellSize.width}
          shellHeight={shellSize.height}
          marqueeRect={marqueeScreen}
          measureRect={measureScreen}
          onChangePrefs={setViewportPrefs}
          onActivatePane={(paneId) => {
            const next = { ...viewportPrefsRef.current, activePaneId: paneId };
            setViewportPrefs(next);
            syncActivePaneCamera(runtimeRef.current?.sceneView, next, orbitRef.current, {
              flying: flyModeRef.current,
              settings: editorSettingsRef.current,
            });
          }}
          onResetCamera={(paneId) => resetCameraView(paneId)}
        />
      ) : (
        <PlayViewportChrome />
      )}
    </div>
  );
}
