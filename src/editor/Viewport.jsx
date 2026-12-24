import { useCallback, useEffect, useRef, useState } from 'react';
import { useEditor } from './EditorContext.jsx';
import { useEditorSettings } from './EditorSettingsContext.jsx';
import { useEditorDialogs } from '../ui/dialogs/EditorDialogContext.jsx';
import { useEditorContextMenu } from '../ui/contextMenu/EditorContextMenu.jsx';
import { WALL_MODULE_SIZE } from '../core/units.js';
import { useAssetBrowser } from './assets/AssetBrowserContext.jsx';
import { CreationToolbar } from './creation/CreationToolbar.jsx';
import { LevelToolModeControls } from './layout/LevelToolModeControls.jsx';
import { commitCreatePlacement } from './creation/commitCreatePlacement.js';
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
import { ViewportLayout } from './viewport/ViewportLayout.jsx';
import { resolvePointerInPanes, syncActivePaneCamera } from './viewport/viewportRuntimeBridge.js';
import { openViewportContextMenu } from './viewport/viewportContextMenu.js';
import { createCanvasDropHandlers } from './viewport/canvasDropHandlers.js';
import { createViewportPointerUp } from './viewport/viewportPointerUp.js';
import { createViewportPointerMove } from './viewport/viewportPointerMove.js';
import { handleGeometryPointerDown } from './viewport/viewportGeometryPointerDown.js';
import { isAdditiveSelectEvent } from './viewport/selectionModifiers.js';
import { handleGizmoPointerDown } from './viewport/viewportGizmoPointerDown.js';
import { handleSurfaceToolPointerDown } from './viewport/viewportSurfacePointerDown.js';
import { handleSnapPointerDown } from './viewport/viewportSnapPointerDown.js';
import { createDualElevateState } from './viewport/dualButtonElevate.js';
import { PlayViewportChrome } from './viewport/PlayViewportChrome.jsx';
import { playViewportShellClass } from './viewport/playViewportShell.js';
import { handleMiddleMousePointerDown, handleViewHelperCreateAndClipPointerDown } from './viewport/viewportPointerDownTools.js';
import { useViewportRuntime } from './viewport/useViewportRuntime.js';
import { useViewportEditorSync } from './viewport/useViewportEditorSync.js';
import { useViewportCameraActions } from './viewport/useViewportCameraActions.js';
import { useViewportKeyboard } from './viewport/useViewportKeyboard.js';
import { useViewportPaneLayout } from './viewport/useViewportPaneLayout.js';
import { useViewportDebugBridge } from './viewport/useViewportDebugBridge.js';
import {
  prefsWithSharedLayout,
  readSharedViewportLayoutMode,
  useSharedViewportLayout,
} from './viewport/sharedViewportLayout.js';
import { useViewportPlacementPreview } from './viewport/useViewportPlacementPreview.js';
import { useOpenMaterialEditor } from './materials/useOpenMaterialEditor.js';
import { useViewportScaleMarks } from './viewport/useViewportScaleMarks.js';

export function Viewport() {
  const shellRef = useRef(null);
  const canvasRef = useRef(null);
  const orbitRef = useRef(null);
  const dragRef = useRef(null);
  // A nested viewport (sky scene) keeps its own prefs key and stays out of the Level editor's layout.
  const viewportScope = useViewportScope();
  // Read once: a viewport's scope does not change while it is mounted.
  const [viewportStorageKey] = useState(viewportScope.storageKey);
  const viewportPrefsRef = useRef(prefsWithSharedLayout(loadViewportPrefs(viewportScope.storageKey)));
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
    selectActors,
    snapSource,
    setSnapSource,
    snapTwoD,
    isEditorActorLocked,
    selectAllActors,
    deselectAllActors,
    cycleGridSize,
    toggleGridSnap,
    selectedActorIds,
    selectedSurfaces,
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
    setGeometryMode,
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
    placeParticleEmitter,
    placeNpcCharacter,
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
    getSelectedSurfaceUv,
    applySelectedMaterialToBrush,
    applySelectedActorUv,
    countSelectedStructuralActors,
    getSelectedActorMaterialId,
    getSelectedActorUv,
    convertActorToConvexBrush,
    updateSelectedLight,
    uvEdit,
  } = useEditor();
  const { settings: editorSettings } = useEditorSettings();
  const { layout, setViewportView } = useLayout();
  const {
    dragMime, registry, materialDefs, selectedAsset, getLensflareDefinition,
  } = useAssetBrowser();
  const { prompt, confirm, alert } = useEditorDialogs();
  const { openContextMenu } = useEditorContextMenu();
  const openMaterialEditor = useOpenMaterialEditor();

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

  const toggleActivePaneGameView = useCallback(() => {
    const prev = viewportPrefsRef.current;
    const activeId = prev.activePaneId;
    const panes = prev.panes.map((p) => (
      p.id === activeId ? { ...p, gameView: p.gameView !== true } : p
    ));
    const next = { ...prev, panes };
    setViewportPrefs(next);
    const on = panes.find((p) => p.id === activeId)?.gameView === true;
    runtimeRef.current?.sceneView?.setGameView?.(on);
    return on;
  }, [setViewportPrefs, runtimeRef]);

  useSharedViewportLayout(setViewportPrefs);
  useViewportScaleMarks(() => runtimeRef.current?.sceneView?.scene);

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
    // Another display may have changed the shared layout while this viewport was unmounted.
    applyView({ ...layout.viewportView, layoutMode: readSharedViewportLayoutMode() });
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

  const { clearPlacementSession, resolveSurfacePose, updatePlacementPreview } = useViewportPlacementPreview({
    runtimeRef,
    gridSize,
    gridSnap,
    placeSessionRef,
  });

  useViewportRuntime({
    attachCanvas,
    layout,
    viewportStorageKey,
    setShellSize,
    setMarqueeScreen,
    shellRef,
    canvasRef,
    orbitRef,
    dragRef,
    viewportPrefsRef,
    shellSizeRef,
    persistTimerRef,
    flyKeysRef,
    flyModeRef,
    ctrlOrbitHeldRef,
    rmbLookHeldRef,
    rmbGestureRef,
    dualElevateRef,
    openViewportContextMenuRef,
    lookRef,
    editorSettingsRef,
    setViewportPrefsRef,
  });

  useViewportEditorSync({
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
  });

  const { focusSelected, storeCameraBookmark, goToCameraBookmark, resetCameraView } = useViewportCameraActions({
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
  });

  useViewportKeyboard({
    runtimeRef,
    mode,
    tool,
    setTool,
    setSelectedSurface,
    setAlignReferenceSurface,
    setStatus,
    transformMode,
    pivotEditMode,
    setPivotEditMode,
    setTransformMode,
    cycleScaleTransform,
    selectAllActors,
    deselectAllActors,
    cycleGridSize,
    toggleGridSnap,
    toggleActivePaneGameView,
    selectedActorIds,
    world,
    gridSize,
    gridSnap,
    geometryMode,
    setGeometryMode,
    setGeometrySelection,
    setSnapSource,
    cancelFaceMove,
    clipSession,
    cancelClipSession,
    commitClipSession,
    deleteSelected,
    duplicateSelected,
    undo,
    redo,
    stop,
    saveLevel,
    saveAll,
    uvEdit,
    focusSelected,
    storeCameraBookmark,
    goToCameraBookmark,
    orbitRef,
    dragRef,
    placeSessionRef,
    editorSettingsRef,
    clearPlacementSession,
    resolveSurfacePose,
    updatePlacementPreview,
  });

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
    tool,
    runtimeRef,
    world,
    pointerNorm,
    selectedActorIds,
    selectedSurfaces,
    materialDefs,
    selectActor,
    setSelectedSurface,
    getSelectedSurfaceMaterialId,
    getSelectedSurfaceUv,
    openMaterialEditor,
    fitSelectedSurfaceUv,
    assignSelectedSurfaceMaterial,
    assignSelectedSurfaceUv,
    resetSelectedSurfaceUv,
    applySelectedMaterialToBrush,
    applySelectedActorUv,
    countSelectedStructuralActors,
    getSelectedActorMaterialId,
    getSelectedActorUv,
    selectedAsset,
    setStatus,
    openContextMenu,
    selectActors,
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
    tool,
    snapSource,
    setSnapSource,
    snapTwoD,
    isEditorActorLocked,
    commitTransforms,
    executeCommand,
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
      handleMiddleMousePointerDown(e, {
        pointerNorm, runtimeRef, orbitRef, mmbSessionRef, editorSettingsRef, setMeasureScreen,
      });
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

    if (handleViewHelperCreateAndClipPointerDown(e, {
      pick, paneId, paneRect, tool, clipSession, world, gridSize, gridSnap, shellSizeRef, orbitRef, dragRef,
      updateCreatePreview, addClipPoint,
    })) return;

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

    // Surface Selection · Align to Neighbor · UV edit (face-level tools).
    if (handleSurfaceToolPointerDown(e, {
      ...pointerDownCtx, tool, uvEdit, transformMode, setSelectedSurface,
      alignReferenceSurface, setAlignReferenceSurface, alignSurfaceToReference,
    }, pick)) return;

    if (tool === 'snap') {
      if (handleSnapPointerDown(e, pointerDownCtx, pick)) return;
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
      return;
    }

    // Actor pick / multi-select — empty space starts marquee.
    // Subtractive: default selects the room/doorway cutter brush (not whole-level World Solid).
    // Alt+click selects World Solid when you need the substrate.
    setSelectedSurface(null);
    const actorId = sceneView.pickActorId(nx, ny, cam, { preferWorldSolid: e.altKey });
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
    uvEdit,
    tool,
    snapSource,
    snapTwoD,
    activePaneCameraMode,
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
      placeParticleEmitter,
      placeNpcCharacter,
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
    uvEdit,
    tool,
    snapSource,
    setSnapSource,
  });

  const { onCanvasDragOver, onCanvasDrop, onCanvasDragLeave } = createCanvasDropHandlers({
    mode,
    tool,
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
    placeParticleEmitter,
    placeNpcCharacter,
    placePrimitiveMesh,
    placePlayerSpawn,
    createCell,
    placeMeshAsset,
    placePrefabAsset,
    prompt,
  });

  useViewportPaneLayout({
    runtimeRef,
    mode,
    viewportPrefs,
    orbitRef,
    viewportPrefsRef,
    shellSizeRef,
    flyModeRef,
    editorSettingsRef,
    setViewportPrefs,
  });

  useViewportDebugBridge({
    runtimeRef,
    focusSelected,
    orbitRef,
    viewportScope,
    viewportPrefsRef,
    shellSizeRef,
    setViewportPrefs,
  });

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
      {mode === 'edit' ? <LevelToolModeControls /> : null}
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
