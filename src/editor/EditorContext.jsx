import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { SavedStateTracker } from './dirtyTracking.js';
import { DEFAULT_GRID_EDITOR_UNITS, GRID_INCREMENTS } from '../core/units.js';
import { loadEditorSettings } from './editorSettingsPrefs.js';
import { HistoryStack } from './history/HistoryStack.js';
import { emptyGeometrySelection } from './geometryEditing/geometrySelection.js';
import { resizeBrushFace } from './brushFactory.js';
import { useAssetBrowser } from './assets/AssetBrowserContext.jsx';
import { getWorldTransform } from '../core/hierarchy.js';
import { useEditorDialogs } from '../ui/dialogs/EditorDialogContext.jsx';
import { reportEditorMessage } from '../ui/dialogs/reportEditorMessage.js';
import { useLevelLifecycle } from './provider/useLevelLifecycle.js';
import { useSelectionAndCreation } from './provider/useSelectionAndCreation.js';
import { useTransformEditing } from './provider/useTransformEditing.js';
import { useAuthoringLayers } from './provider/useAuthoringLayers.js';
import { useOutlinerLayout } from './provider/useOutlinerLayout.js';
import { useBrushEditing } from './provider/useBrushEditing.js';
import { useComponentAndWorldEditing } from './provider/useComponentAndWorldEditing.js';
import { useParametricShapeEditing } from './provider/useParametricShapeEditing.js';
import { usePlacementAndPrefabs } from './provider/usePlacementAndPrefabs.js';
import { useSurfaceAndGeometryModes } from './provider/useSurfaceAndGeometryModes.js';
import { useExtrudeAndClip } from './provider/useExtrudeAndClip.js';
import { useSurfaceMaterials } from './provider/useSurfaceMaterials.js';
import { useUvEditMode } from './provider/useUvEditMode.js';
import { setFaceTextureAssignHandler } from './projectArt/faceTextureIntent.js';
import { useGizmoOptions } from './provider/useGizmoOptions.js';
import { useEditLockGuards } from './provider/useEditLockGuards.js';
import { useSelectionVisualSync } from './provider/useSelectionVisualSync.js';
import { useWorldMutation } from './provider/useWorldMutation.js';
import { useRuntimeAttach } from './provider/useRuntimeAttach.js';
import { useDirtyTracking } from './provider/useDirtyTracking.js';
import { useRenameAndHistory } from './provider/useRenameAndHistory.js';
import { usePlayControl } from './provider/usePlayControl.js';
import { restoreOrBootstrapProjectSession } from './projectSessionBootstrap.js';
import { LEVELS_FOLDER_SOURCE } from './provider/levelSources.js';

const EditorContext = createContext(null);

/** Fallback when there is no recent level still present on disk. */
const STARTUP_LEVEL_FALLBACK = 'test-room.json';

/**
 * `startupLevel` is the level file loaded on mount. Tests may pass `null` (no auto-load) or an
 * injectable `levelSource`. Sky scene editing uses `beginSkySceneSession` on this same provider
 * (no nested EditorProvider). Default restores the last loaded level (Open Recent), falling back
 * to test-room.json when that map exists, otherwise an empty starter session.
 */
export function EditorProvider({
  children,
  startupLevel = STARTUP_LEVEL_FALLBACK,
  levelSource: levelSourceProp = undefined,
  // Initial flag for tests; runtime sky editing flips this via begin/endSkySceneSession.
  isSkyScene: isSkySceneProp = false,
}) {
  const {
    assetResolver,
    revision: assetRevision,
    registry: assetRegistry,
    refreshRegistry,
    savePrefabDefinition,
    getPrefabDefinition,
    getPrefabDefinitionSync,
    selectAsset,
  } = useAssetBrowser();
  const dialogs = useEditorDialogs();
  const runtimeRef = useRef(null);
  const [world, setWorld] = useState(null);
  const [selectedActorIds, setSelectedActorIds] = useState([]);
  const [mode, setMode] = useState('edit');
  // Set while the in-editor Play start is awaiting physics init. The mode only flips to 'play'
  // after that await, so the hooks get 'play' from hookMode to block their edit guards in the gap.
  const [playStarting, setPlayStarting] = useState(false);
  const hookMode = playStarting ? 'play' : mode;
  const [tool, setToolState] = useState('select'); // select | surface | align | geometry | snap | box | …
  /** Snap helper temporary pivot (editor UI only; never writes contentOffset). */
  const [snapSource, setSnapSource] = useState(null);
  const [snapTwoD, setSnapTwoD] = useState(false);
  const setTool = useCallback((next) => {
    setToolState(next);
    if (next !== 'snap') {
      setSnapSource(null);
      setSnapTwoD(false);
    }
  }, []);
  /** @type {[{ actorId: string, surfaceId: string } | null]} */
  const [selectedSurface, setSelectedSurfaceState] = useState(null);
  /** Multi-face picks (Shift+click). Primary is always selectedSurface. */
  const [selectedSurfaces, setSelectedSurfacesState] = useState([]);
  /** Align-to-Neighbor reference surface (Phase 2E.3). */
  const [alignReferenceSurface, setAlignReferenceSurfaceState] = useState(null);
  /** Geometry Face/Edge/Vertex mode (Phase 2F.1). UI state only. */
  const [geometryMode, setGeometryModeState] = useState('face');
  const [geometrySelection, setGeometrySelectionState] = useState(() => emptyGeometrySelection('face'));
  const geometrySelectionRef = useRef(geometrySelection);
  geometrySelectionRef.current = geometrySelection;
  /** Clip session: interactive three-point plane + keep mode. */
  const [clipSession, setClipSessionState] = useState(null);
  const clipSessionRef = useRef(clipSession);
  clipSessionRef.current = clipSession;
  const [extrudePreview, setExtrudePreviewState] = useState(null);
  const extrudePreviewRef = useRef(extrudePreview);
  extrudePreviewRef.current = extrudePreview;
  /** Last valid preview during a face-move drag (restored on invalid release). */
  const faceMovePreviewRef = useRef(null);
  const { transformMode, pivotEditMode, gizmoSpace, scaleHandleStyle, setTransformMode, setPivotEditMode, setGizmoSpace, setScaleHandleStyle, cycleScaleTransform } = useGizmoOptions({
    runtimeRef,
  });
  const [levelName, setLevelName] = useState('test-room.json');
  const [levels, setLevels] = useState([]);
  const [status, setStatusState] = useState('Ready');
  const [gridSize, setGridSizeState] = useState(() => {
    const s = loadEditorSettings();
    return GRID_INCREMENTS.includes(s.gridSize) ? s.gridSize : DEFAULT_GRID_EDITOR_UNITS;
  });
  /** When false, placement/gizmo snaps are freeform (surface contact preserved). Displays start with snap on. */
  const [gridSnap, setGridSnapState] = useState(true);
  const [revision, setRevision] = useState(0);
  const [historyFlags, setHistoryFlags] = useState({ canUndo: false, canRedo: false });
  /** @type {[{ kind: 'project'|'tutorial'|'skyScene', readOnlyDisk: boolean, lessonId: string|null, displayName: string }]} */
  const [levelSession, setLevelSession] = useState({
    kind: 'project',
    readOnlyDisk: false,
    lessonId: null,
    displayName: null,
  });
  const sessionStackRef = useRef([]);
  /** Last loaded/saved content; see dirtyTracking.js. UI shows `dirty`. */
  const savedStateRef = useRef(null);
  if (!savedStateRef.current) savedStateRef.current = new SavedStateTracker();
  const [dirty, setDirty] = useState(false);

  // Mutable load/save target: Levels folder by default; sky session swaps to SKY_SCENE_SOURCE.
  // Ref-only (begin/end update it); isSkyScene state drives Play / allowSkyboxActor re-renders.
  const levelSourceRef = useRef(levelSourceProp || LEVELS_FOLDER_SOURCE);
  const [isSkyScene, setIsSkySceneState] = useState(() => Boolean(isSkySceneProp));
  const isSkySceneRef = useRef(Boolean(isSkySceneProp));
  const setIsSkyScene = useCallback((next) => {
    const value = Boolean(next);
    isSkySceneRef.current = value;
    setIsSkySceneState(value);
  }, []);
  const setLevelSource = useCallback((next) => {
    levelSourceRef.current = next || LEVELS_FOLDER_SOURCE;
  }, []);
  /** After sky scene save: link the Skybox draft (awaited before registry refresh). */
  const skySceneSavedRef = useRef(null);

  /**
   * Batch 9 — editor-only layer UI (hidden/locked/solo). Not written to level JSON.
   * Solo.previousHidden restores visibility when solo clears.
   */
  const [layerUi, setLayerUi] = useState(() => ({
    hidden: new Set(),
    locked: new Set(),
    solo: { activeLayerId: null, previousHidden: null },
  }));
  const layerUiRef = useRef(layerUi);
  layerUiRef.current = layerUi;

  // Push session layer UI into SceneView so visibility/pick stay in sync without rebuild.
  useEffect(() => {
    runtimeRef.current?.sceneView?.setLayerUi?.(layerUi);
  }, [layerUi]);

  const bump = useCallback(() => setRevision((r) => r + 1), []);

  /** Toolbar status only (high-frequency edits / undo). */
  const setStatus = useCallback((message) => {
    setStatusState(String(message ?? ''));
  }, []);

  /**
   * Status bar; opens a dialog only for errors / warnings (or `{ dialog: true }`).
   * Routine success lines (Saved / New map / Loaded…) stay status-bar only.
   */
  const notify = useCallback((message, options = {}) => {
    reportEditorMessage(setStatusState, dialogs, message, options);
  }, [dialogs]);

  const worldRef = useRef(null);
  worldRef.current = world;
  const levelNameRef = useRef(levelName);
  levelNameRef.current = levelName;
  const selectedRef = useRef(selectedActorIds);
  selectedRef.current = selectedActorIds;
  const gridRef = useRef(gridSize);
  gridRef.current = gridSize;
  const gridSnapRef = useRef(gridSnap);
  gridSnapRef.current = gridSnap;

  const { rejectSubtractIfTooComplex, reportCutterConvexConflicts, isEditorActorLocked, rejectIfActiveLayerLocked, takeEditableSelection } = useEditLockGuards({
    mode,
    layerUiRef,
    setStatus,
    notify,
    worldRef,
    selectedRef,
  });

  const historyRef = useRef(null);
  if (!historyRef.current) {
    historyRef.current = new HistoryStack({
      onChange: (h) => setHistoryFlags({ canUndo: h.canUndo, canRedo: h.canRedo }),
    });
  }

  const { syncSelectionVisual, clearSelectedSurfaceState, syncGeometrySelectionVisual, clearGeometrySelectionState } = useSelectionVisualSync({
    setSelectedSurfaceState,
    setSelectedSurfacesState,
    setGeometrySelectionState,
    runtimeRef,
    geometrySelectionRef,
    worldRef,
  });

  const { afterWorldMutation, executeCommand, recordCommand } = useWorldMutation({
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
  });

  const { attachCanvas } = useRuntimeAttach({
    assetResolver,
    assetRevision,
    setMode,
    runtimeRef,
    worldRef,
    selectedRef,
    gridRef,
  });

  const {
    applyLevelData,
    beginSkySceneSession,
    beginTutorialSession,
    confirmDiscardChanges,
    createNewMap,
    endAllTutorialSessions,
    endSkySceneSession,
    endTutorialSession,
    loadLevel,
    loadLevelUnchecked,
    refreshLevels,
    restartTutorialSession,
    saveAll,
    saveLevel,
    saveLevelAs,
    saveSkySceneAs,
    saveTutorialWorkAs,
    setGridSize,
    setGridSnap,
  } = useLevelLifecycle({
    bump,
    dialogs,
    geometrySelectionRef,
    gridRef,
    gridSnapRef,
    historyRef,
    isSkySceneRef,
    levelName,
    levelNameRef,
    levelSession,
    levelSourceRef,
    notify,
    refreshRegistry,
    runtimeRef,
    savedStateRef,
    sessionStackRef,
    setAlignReferenceSurfaceState,
    setDirty,
    setGeometryModeState,
    setGeometrySelectionState,
    setGridSizeState,
    setGridSnapState,
    setIsSkyScene,
    setLevelName,
    setLevelSession,
    setLevelSourceState: setLevelSource,
    setLevels,
    setMode,
    setSelectedActorIds,
    setSelectedSurfaceState,
    setSelectedSurfacesState,
    setStatus,
    setTool,
    setWorld,
    skySceneSavedRef,
    world,
    worldRef,
  });

  // Startup load. Runs exactly once: it reads the latest callbacks through a
  // ref so a changing callback identity can never reload (and so replace) the
  // authored world. Prefers the last loaded level from Open Recent; a project
  // with no game map boots the same empty starter session as Create Project.
  const startupRef = useRef({ started: false });
  startupRef.current.refreshLevels = refreshLevels;
  startupRef.current.loadLevel = loadLevelUnchecked;
  startupRef.current.notify = notify;
  useEffect(() => {
    if (startupRef.current.started) return;
    startupRef.current.started = true;
    if (startupLevel === null) return;
    const run = startupRef.current;
    const listLevels = levelSourceRef.current?.list || LEVELS_FOLDER_SOURCE.list;
    const fallback = typeof startupLevel === 'string' ? startupLevel : STARTUP_LEVEL_FALLBACK;
    run.refreshLevels()
      .then(async () => {
        let available = [];
        try {
          available = await listLevels();
        } catch {
          available = [];
        }
        await restoreOrBootstrapProjectSession({
          available,
          fallback,
          loadLevel: run.loadLevel,
          applyLevelData,
          selectAsset,
          gridSize,
          onLoadFailed: (err) => run.notify(`Init failed: ${err.message}`),
        });
      })
      .catch((err) => {
        run.notify(`Init failed: ${err.message}`);
      });
  }, [startupLevel, applyLevelData, selectAsset, gridSize]);

  useDirtyTracking({
    world,
    revision,
    historyFlags,
    setDirty,
    savedStateRef,
    worldRef,
  });

    const {
    autoCapturePrefabOverrides,
    buildPrefabOverrideCommands,
    createBrushAtBounds,
    cycleGridSize,
    deleteSelected,
    deselectAllActors,
    duplicateSelected,
    selectActor,
    selectActors,
    selectAllActors,
    toggleGridSnap,
  } = useSelectionAndCreation({
    executeCommand,
    geometrySelectionRef,
    getPrefabDefinition,
    getPrefabDefinitionSync,
    gridRef,
    mode: hookMode,
    rejectIfActiveLayerLocked,
    rejectSubtractIfTooComplex,
    reportCutterConvexConflicts,
    runtimeRef,
    selectedRef,
    setGeometrySelectionState,
    setGridSize,
    setGridSnap,
    setSelectedActorIds,
    setSelectedSurfaceState,
    setSelectedSurfacesState,
    setTool,
    syncGeometrySelectionVisual,
    syncSelectionVisual,
    takeEditableSelection,
    world,
    worldRef,
  });

    const {
    applyPivotPresetToSelected,
    assignSelectedToCell,
    beginFaceMoveDrag,
    cancelFaceMove,
    commitBrushGeometry,
    commitFaceMove,
    commitPivotChanges,
    commitTransforms,
    createCell,
    createFolderFromSelection,
    previewActorLocalTransforms,
    previewActorPositions,
    previewBrushGeometry,
    previewFaceMove,
    reparentSelected,
    reorderSelectedBeside,
    setSelectedActorFlags,
    updateSelectedContentOffset,
    updateSelectedTransform,
  } = useTransformEditing({
    assetResolver,
    autoCapturePrefabOverrides,
    buildPrefabOverrideCommands,
    executeCommand,
    faceMovePreviewRef,
    geometrySelectionRef,
    gridRef,
    gridSnapRef,
    isEditorActorLocked,
    layerUiRef,
    mode: hookMode,
    rejectIfActiveLayerLocked,
    rejectSubtractIfTooComplex,
    runtimeRef,
    selectedRef,
    setDirty,
    setStatus,
    syncGeometrySelectionVisual,
    world,
  });

    const {
    assignActorsToAuthoringLayer,
    assignSelectedToAuthoringLayer,
    createAuthoringLayer,
    deleteAuthoringLayerById,
    reorderAuthoringLayers,
    selectActorsInAuthoringLayer,
    setActiveAuthoringLayer,
    setAuthoringLayerSolo,
    toggleAuthoringLayerHidden,
    toggleAuthoringLayerLocked,
    updateAuthoringLayer,
  } = useAuthoringLayers({
    bump,
    executeCommand,
    layerUiRef,
    mode: hookMode,
    notify,
    selectActors,
    selectedRef,
    setLayerUi,
    setStatus,
    world,
  });

  const {
    createOutlinerCategory,
    renameOutlinerCategoryById,
    deleteOutlinerCategoryById,
    setOutlinerCategoryIconColorById,
    placeOutlinerRoots,
  } = useOutlinerLayout({
    bump,
    executeCommand,
    mode: hookMode,
    world,
  });

    const {
    addBrushOpening,
    removeBrushOpening,
    setSelectedBrushOpenings,
    updateBrushOpening,
    updateSelectedBrush,
  } = useBrushEditing({
    autoCapturePrefabOverrides,
    commitBrushGeometry,
    executeCommand,
    gridRef,
    isEditorActorLocked,
    mode: hookMode,
    rejectSubtractIfTooComplex,
    runtimeRef,
    selectedRef,
    setStatus,
    world,
  });

    const {
    commitEnvironmentGesture,
    commitLightGesture,
    commitPrimitiveMeshGesture,
    commitWorldAmbientGesture,
    commitWorldRendererGesture,
    commitWorldSceneGesture,
    commitWorldPlayGesture,
    commitWorldPostProcessingGesture,
    addStarterLightingRig,
    rebuildSelectedActorVisual,
    resetWorldPostProcessingAll,
    resetWorldPostProcessingEffect,
    updateSelectedEnvironment,
    updateSelectedLight,
    updateSelectedParticleEmitter,
    updateSelectedNpcCharacter,
    updateSelectedPlayerSpawn,
    updateSelectedPrimitiveMesh,
    updateWorldAmbient,
    updateWorldPlay,
    updateWorldPostProcessing,
    updateWorldRenderer,
    updateWorldScene,
  } = useComponentAndWorldEditing({
    autoCapturePrefabOverrides,
    bump,
    executeCommand,
    isEditorActorLocked,
    mode: hookMode,
    recordCommand,
    runtimeRef,
    selectedRef,
    setStatus,
    world,
    worldRef,
  });

    const {
    commitStaticMeshGesture,
    joinSelectedWallToNearest,
    updateSelectedArch,
    updateSelectedColumn,
    updateSelectedCurvedWall,
    updateSelectedRamp,
    updateSelectedStair,
    updateSelectedStaticMesh,
  } = useParametricShapeEditing({
    autoCapturePrefabOverrides,
    bump,
    executeCommand,
    gridRef,
    isEditorActorLocked,
    mode: hookMode,
    rebuildSelectedActorVisual,
    recordCommand,
    selectedRef,
    setStatus,
    world,
  });

    const {
    applyPrefabSourceUpdate,
    createPrefabFromSelection,
    placeEnvironment,
    placeLight,
    placeMeshAsset,
    placeParticleEmitter,
    placeNpcCharacter,
    placePlayerSpawn,
    placePrefabAsset,
    placePrimitiveMesh,
    recordSelectedPrefabOverride,
    revertSelectedPrefabOverride,
    unpackSelectedPrefab,
    updatePrefabAssetFromSelection,
  } = usePlacementAndPrefabs({
    assetRegistry,
    bump,
    executeCommand,
    getPrefabDefinition,
    getPrefabDefinitionSync,
    gridRef,
    gridSnapRef,
    mode: hookMode,
    notify,
    rejectIfActiveLayerLocked,
    savePrefabDefinition,
    selectedRef,
    world,
    worldRef,
    allowSkyboxActor: !isSkyScene,
    updateWorldScene,
  });

    const {
    alignSurfaceToReference,
    convertActorToConvexBrush,
    convertSelectedToConvexBrush,
    setAlignReferenceSurface,
    setGeometryMode,
    setGeometrySelection,
    setSelectedSurface,
    updateSelectedConvexBrush,
  } = useSurfaceAndGeometryModes({
    alignReferenceSurface,
    autoCapturePrefabOverrides,
    clearGeometrySelectionState,
    clearSelectedSurfaceState,
    executeCommand,
    geometryMode,
    geometrySelection,
    geometrySelectionRef,
    isEditorActorLocked,
    mode: hookMode,
    notify,
    runtimeRef,
    selectedRef,
    selectedSurfaces,
    setAlignReferenceSurfaceState,
    setGeometryModeState,
    setGeometrySelectionState,
    setSelectedActorIds,
    setSelectedSurfaceState,
    setSelectedSurfacesState,
    setStatus,
    syncGeometrySelectionVisual,
    syncSelectionVisual,
    tool,
    updateSelectedBrush,
    world,
  });

    const {
    addClipPoint,
    beginClipSession,
    cancelClipSession,
    clearExtrudePreview,
    commitClipSession,
    commitExtrudeFace,
    previewExtrudeFace,
    setClipPlaneFromFace,
    setClipSessionMode,
  } = useExtrudeAndClip({
    autoCapturePrefabOverrides,
    clipSessionRef,
    executeCommand,
    extrudePreviewRef,
    geometrySelectionRef,
    gridSize,
    gridSnap,
    isEditorActorLocked,
    mode: hookMode,
    notify,
    selectedRef,
    setClipSessionState,
    setExtrudePreviewState,
    setStatus,
    setTool,
    world,
  });

    const {
    applySelectedMaterialToBrush,
    applySelectedActorUv,
    assignSelectedSurfaceMaterial,
    assignSelectedSurfaceUv,
    canFitSelectedSurfaceUv,
    countSelectedStructuralActors,
    fitSelectedSurfaceUv,
    getSelectedActorMaterialId,
    getSelectedActorUv,
    getSelectedSurfaceMaterialId,
    getSelectedSurfaceUv,
    resetSelectedSurfaceUv,
  } = useSurfaceMaterials({
    executeCommand,
    mode: hookMode,
    selectedRef,
    selectedSurface,
    setSelectedActorIds,
    syncSelectionVisual,
    tool,
    updateSelectedArch,
    updateSelectedBrush,
    updateSelectedColumn,
    updateSelectedConvexBrush,
    updateSelectedCurvedWall,
    updateSelectedRamp,
    updateSelectedStair,
    world,
  });

  const uvEdit = useUvEditMode({
    world,
    mode: hookMode,
    tool,
    runtimeRef,
    selectedRef,
    selectedSurface,
    recordCommand,
    autoCapturePrefabOverrides,
    selectActor,
    setSelectedSurface,
    setStatus,
  });

  // Face Generate Texture Accept → assign material without OpenArt importing React.
  useEffect(() => {
    setFaceTextureAssignHandler((materialId, target) => {
      assignSelectedSurfaceMaterial(materialId, target);
      return true;
    });
    return () => setFaceTextureAssignHandler(null);
  }, [assignSelectedSurfaceMaterial]);

  const { renameSelected, undo, redo } = useRenameAndHistory({
    isEditorActorLocked,
    afterWorldMutation,
    executeCommand,
    autoCapturePrefabOverrides,
    world,
    mode,
    runtimeRef,
    bump,
    setStatus,
    worldRef,
    selectedRef,
    historyRef,
  });

  const { play, stop } = usePlayControl({
    clearSelectedSurfaceState,
    clearGeometrySelectionState,
    setWorld,
    setSelectedActorIds,
    setMode,
    setPlayStarting,
    setTool,
    runtimeRef,
    bump,
    setStatus,
    notify,
    worldRef,
    levelNameRef,
    isSkyScene,
  });

  const selectedActor = useMemo(() => {
    if (!world || selectedActorIds.length === 0) return null;
    const id = selectedActorIds[selectedActorIds.length - 1];
    return world.getActor(id);
  }, [world, selectedActorIds, revision]);

  const value = {
    runtimeRef,
    world,
    selectedActorIds,
    selectedActorId: selectedActorIds[selectedActorIds.length - 1] || null,
    selectedActor,
    mode,
    tool,
    setTool,
    snapSource,
    setSnapSource,
    snapTwoD,
    setSnapTwoD,
    selectedSurface,
    selectedSurfaces,
    setSelectedSurface,
    alignReferenceSurface,
    setAlignReferenceSurface,
    alignSurfaceToReference,
    assignSelectedSurfaceMaterial,
    assignSelectedSurfaceUv,
    resetSelectedSurfaceUv,
    fitSelectedSurfaceUv,
    canFitSelectedSurfaceUv,
    getSelectedSurfaceMaterialId,
    getSelectedSurfaceUv,
    applySelectedActorUv,
    countSelectedStructuralActors,
    getSelectedActorMaterialId,
    getSelectedActorUv,
    uvEdit,
    geometryMode,
    setGeometryMode,
    geometrySelection,
    setGeometrySelection,
    beginFaceMoveDrag,
    previewFaceMove,
    commitFaceMove,
    cancelFaceMove,
    transformMode,
    setTransformMode,
    pivotEditMode,
    setPivotEditMode,
    gizmoSpace,
    setGizmoSpace,
    scaleHandleStyle,
    setScaleHandleStyle,
    cycleScaleTransform,
    commitPivotChanges,
    applyPivotPresetToSelected,
    updateSelectedContentOffset,
    levelName,
    setLevelName,
    levels,
    status,
    setStatus,
    notify,
    allowSkyboxActor: !isSkyScene,
    isSkyScene,
    gridSize,
    setGridSize,
    gridSnap,
    setGridSnap,
    gridIncrements: GRID_INCREMENTS,
    revision,
    canUndo: historyFlags.canUndo,
    canRedo: historyFlags.canRedo,
    attachCanvas,
    loadLevel,
    loadLevelUnchecked,
    saveLevel,
    saveLevelAs,
    saveSkySceneAs,
    saveAll,
    createNewMap,
    isDirty: dirty,
    setDirty,
    confirmDiscardChanges,
    applyLevelData,
    levelSession,
    beginSkySceneSession,
    endSkySceneSession,
    beginTutorialSession,
    endTutorialSession,
    endAllTutorialSessions,
    restartTutorialSession,
    saveTutorialWorkAs,
    refreshLevels,
    selectActor,
    selectActors,
    selectAllActors,
    deselectAllActors,
    cycleGridSize,
    toggleGridSnap,
    createBrushAtBounds,
    deleteSelected,
    duplicateSelected,
    commitTransforms,
    commitBrushGeometry,
    previewActorPositions,
    previewActorLocalTransforms,
    previewBrushGeometry,
    updateSelectedTransform,
    updateSelectedBrush,
    updateSelectedConvexBrush,
    convertSelectedToConvexBrush,
    convertActorToConvexBrush,
    reportCutterConvexConflicts,
    clipSession,
    extrudePreview,
    previewExtrudeFace,
    commitExtrudeFace,
    clearExtrudePreview,
    beginClipSession,
    setClipSessionMode,
    cancelClipSession,
    addClipPoint,
    setClipPlaneFromFace,
    commitClipSession,
    setSelectedBrushOpenings,
    addBrushOpening,
    updateBrushOpening,
    removeBrushOpening,
    updateSelectedLight,
    updateSelectedParticleEmitter,
    updateSelectedNpcCharacter,
    updateSelectedPlayerSpawn,
    commitLightGesture,
    updateSelectedEnvironment,
    commitEnvironmentGesture,
    updateSelectedPrimitiveMesh,
    commitPrimitiveMeshGesture,
    updateWorldAmbient,
    commitWorldAmbientGesture,
    updateWorldScene,
    commitWorldSceneGesture,
    addStarterLightingRig,
    updateWorldPlay,
    commitWorldPlayGesture,
    updateWorldRenderer,
    commitWorldRendererGesture,
    updateWorldPostProcessing,
    commitWorldPostProcessingGesture,
    resetWorldPostProcessingEffect,
    resetWorldPostProcessingAll,
    updateSelectedStaticMesh,
    commitStaticMeshGesture,
    getStaticMeshSlots: (actorId) => (
      runtimeRef.current?.sceneView?.getStaticMeshSlots?.(actorId) || []
    ),
    getStaticMeshTriangleCounts: (actorId) => (
      runtimeRef.current?.sceneView?.getStaticMeshTriangleCounts?.(actorId) || []
    ),
    updateSelectedRamp,
    updateSelectedStair,
    updateSelectedColumn,
    updateSelectedArch,
    updateSelectedCurvedWall,
    joinSelectedWallToNearest,
    placeMeshAsset,
    placeLight,
    placeEnvironment,
    placeParticleEmitter,
    placeNpcCharacter,
    placePrimitiveMesh,
    placePlayerSpawn,
    placePrefabAsset,
    createPrefabFromSelection,
    updatePrefabAssetFromSelection,
    applyPrefabSourceUpdate,
    unpackSelectedPrefab,
    recordSelectedPrefabOverride,
    revertSelectedPrefabOverride,
    applySelectedMaterialToBrush,
    reparentSelected,
    reorderSelectedBeside,
    createCell,
    createFolderFromSelection,
    assignSelectedToCell,
    setSelectedActorFlags,
    layerUi,
    isEditorActorLocked,
    setActiveAuthoringLayer,
    assignActorsToAuthoringLayer,
    assignSelectedToAuthoringLayer,
    createAuthoringLayer,
    updateAuthoringLayer,
    reorderAuthoringLayers,
    deleteAuthoringLayerById,
    toggleAuthoringLayerHidden,
    toggleAuthoringLayerLocked,
    setAuthoringLayerSolo,
    selectActorsInAuthoringLayer,
    createOutlinerCategory,
    renameOutlinerCategoryById,
    deleteOutlinerCategoryById,
    setOutlinerCategoryIconColorById,
    placeOutlinerRoots,
    getWorldTransform: (actor) => (world && actor ? getWorldTransform(actor, world) : null),
    renameSelected,
    resizeBrushFace,
    undo,
    redo,
    // Viewport records the camera-bookmark command (Ctrl+1-9) through this.
    executeCommand,
    play,
    stop,
  };

  return (
    <EditorContext.Provider value={value}>
      {children}
    </EditorContext.Provider>
  );
}

export function useEditor() {
  const ctx = useContext(EditorContext);
  if (!ctx) throw new Error('useEditor must be used within EditorProvider');
  return ctx;
}
