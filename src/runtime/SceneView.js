import * as THREE from 'three';
import { DEFAULT_GRID_EDITOR_UNITS } from '../core/units.js';
import { DEFAULT_WORLD_AMBIENT, DEFAULT_WORLD_SCENE, DEFAULT_WORLD_RENDERER, WORLD_AMBIENT_LIGHT_RATIO, normalizeWorldScene, normalizeWorldRenderer } from '../core/World.js';
import { guardWebGLContext, releaseDetachedContext } from './webglContextGuard.js';
import { PostProcessingController } from './postprocessing/PostProcessingController.js';
import { PlanarFloorReflectorManager } from './planarFloorReflector.js';
import { SkySceneBackdrop } from './skyScene/SkySceneBackdrop.js';
import { SkySceneController } from './skyScene/SkySceneController.js';
import { SkyCloudSphere } from './skyScene/SkyCloudSphere.js';
import { activeSkySceneTarget } from '../rules/skySceneRule.js';
import { activeSkyCloudTarget } from '../rules/skyCloudRule.js';
import { normalizePostProcessing } from './postprocessing/postProcessingState.js';
import { AtmosphereController, syncCameraAtmosphereLayer } from './atmosphere/AtmosphereController.js';
import { BrushGizmo } from './BrushGizmo.js';
import { UvFaceWidget } from './uvFaceWidget.js';
import { WorldEnvironmentController } from './WorldEnvironmentController.js';
import { disposeObject, createEmptySyncStats, DEFAULT_VIEWPORT_COLORS, EDIT_FILL_BASE_INTENSITY, EDIT_FILL2_BASE_INTENSITY } from './sceneView/shared.js';
import { SceneSettingsMethods } from './sceneView/sceneSettings.js';
import { ViewportRenderingMethods } from './sceneView/viewportRendering.js';
import { installShadowFrameGate } from './sceneView/shadowFrameGate.js';
import { ActorSyncMethods } from './sceneView/actorSync.js';
import { GeometryVisualMethods } from './sceneView/geometryVisuals.js';
import { ModularPieceVisualMethods } from './sceneView/modularPieceVisuals.js';
import { StaticMeshVisualMethods } from './sceneView/staticMeshVisuals.js';
import { NpcCharacterVisualMethods } from './sceneView/npcCharacterVisuals.js';
import { LightEnvironmentVisualMethods } from './sceneView/lightEnvironmentVisuals.js';
import { SelectionGizmoMethods } from './sceneView/selectionGizmos.js';
import { PickingMethods } from './sceneView/picking.js';
import { SnapHelperMethods } from './sceneView/snapHelper.js';
import { CreatePreviewMethods } from './sceneView/createPreviews.js';
import { UvEditMethods } from './sceneView/uvEdit.js';
import { RenderQualityMethods } from './sceneView/renderQuality.js';
import { LevelCollisionOverlayMethods } from './sceneView/levelCollisionOverlay.js';
import { installMethods } from './sceneView/installMethods.js';

export { hideViewHelperNegativeAxes } from './sceneView/shared.js';

export class SceneView {
  /**
   * `sharedRenderer` is set for a sky scene view. Such a view builds its scene on another
   * view's WebGLRenderer, so it must not change renderer settings, pixel ratio or post-processing,
   * and must not dispose the renderer. Only the owning view does those things.
   */
  constructor({ canvas, editMode = true, sharedRenderer = null } = {}) {
    this.canvas = canvas;
    this.editMode = editMode;
    this.ownsRenderer = !sharedRenderer;
    /**
     * Batch 9 — editor-only authoring layer UI filters (hidden/locked/solo).
     * Never written to level JSON; ignored while editMode is false (Play).
     */
    this.layerUi = null;
    /** Unreal-style Game View (G) — hides editor helpers while editing. */
    this.gameView = false;
    /** Which helpers Game View hides. Missing keys follow the default hide-all set. */
    this.gameViewHide = null;
    this.viewportColors = { ...DEFAULT_VIEWPORT_COLORS };
    /** Edit-mode subtract fill visibility. */
    this.subtractFillVisible = true;
    /** Edit-mode subtract cutter edge-line visibility. */
    this.subtractEdgesVisible = true;
    /** Edit-mode subtract fill opacity (0–1). Edge lines stay opaque. */
    this.subtractFillOpacity = 0.14;
    /** Opacity of the selection-colored tint on selected faces / objects. */
    this.selectionHighlightOpacity = 0.5;
    /** Edit-mode light gizmos (THREE.Light objects stay active either way). */
    this.lightHelpersVisible = true;
    /** Per-pane Show flags; missing stays on. Game View still hides helpers. */
    this.showPlayerStart = true;
    this.showCharacters = true;
    this.showParticles = true;
    this.showEnvironmentHandles = true;
    this.showFolders = true;
    this.showCollision = true;
    this.selectionBoundsVisible = true;
    /** Construction grid lines. Game View still hides them. */
    this.showGrid = true;
    /** Construction grid draw extent in editor units (see GRID_EXTENT_PRESETS). */
    this.gridExtentEditorUnits = 2400;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(this.viewportColors.background);

    this.camera = new THREE.PerspectiveCamera(60, 1, 0.05, 500);
    syncCameraAtmosphereLayer(this.camera, true);
    this.camera.position.set(6, 5, 8);
    this.camera.lookAt(0, 1.5, 0);

    if (sharedRenderer) {
      this.renderer = sharedRenderer;
    } else {
      this.renderer = new THREE.WebGLRenderer({
        canvas,
        antialias: true,
        alpha: false,
      });
    }
    /** Multiplier for CSS UI scale (EditorShell transform) so the buffer stays sharp. */
    this._uiScale = 1;
    if (this.ownsRenderer) {
      this._contextGuard = guardWebGLContext(this.renderer);
      this._applyOutputPixelRatio();
      this.renderer.shadowMap.enabled = true;
      this.renderer.shadowMap.type = THREE.PCFShadowMap;
      installShadowFrameGate(this.renderer);
      this.renderer.outputColorSpace = THREE.SRGBColorSpace;
      this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
      this.renderer.toneMappingExposure = 0.95;
    }

    this.worldEnvironment = new WorldEnvironmentController(this.renderer, this.scene, {
      intensity: DEFAULT_WORLD_AMBIENT.intensity,
    });
    /** @deprecated use worldEnvironment.studioEnvironment — kept for older tests */
    this._studioEnv = this.worldEnvironment.studioEnvironment;

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy?.() || 8;
    this.maxAnisotropy = Math.min(16, maxAniso);

    this.root = new THREE.Group();
    this.root.name = 'WorldRoot';
    this.scene.add(this.root);

    // Editor fill lights — hidden in play so authored lights dominate.
    // Levels override via world.ambient (World Settings) — drives IBL + AmbientLight.
    this._worldAmbient = { ...DEFAULT_WORLD_AMBIENT };
    this._worldScene = normalizeWorldScene(DEFAULT_WORLD_SCENE);
    this._worldRenderer = normalizeWorldRenderer(DEFAULT_WORLD_RENDERER);
    this.ambient = new THREE.AmbientLight(
      DEFAULT_WORLD_AMBIENT.color,
      DEFAULT_WORLD_AMBIENT.intensity * WORLD_AMBIENT_LIGHT_RATIO,
    );
    this.scene.add(this.ambient);

    this.editFill = new THREE.DirectionalLight(0x7a9ac0, EDIT_FILL_BASE_INTENSITY);
    this.editFill.position.set(6, 10, 4);
    this.editFill.castShadow = false;
    this.scene.add(this.editFill);
    this.editFill2 = new THREE.DirectionalLight(0x405070, EDIT_FILL2_BASE_INTENSITY);
    this.editFill2.position.set(-5, 4, -6);
    this.editFill2.castShadow = false;
    this.scene.add(this.editFill2);

    this.gridHelper = null;
    this.gridSize = DEFAULT_GRID_EDITOR_UNITS;
    this._actorMeshes = new Map();
    /** actorId → highest visualEpoch ever assigned (survives delete for undo recreate). */
    this._actorEpochHighWater = new Map();
    this._selectionHelpers = [];
    /** Whole-object selection tint overlays (editor-only, see selectionGizmos.js). */
    this._objectHighlightOverlays = [];
    this._surfaceHighlight = null;
    /** @type {{ actorId: string, surfaceId: string } | null} */
    this.selectedSurface = null;
    /** @type {Array<{ actorId: string, surfaceId: string }>} */
    this.selectedSurfaces = [];
    /** Align-to-Neighbor reference (Phase 2E.3); highlighted separately from selection. */
    this.alignReferenceSurface = null;
    this.selectedActorIds = [];
    /** @type {{ mode: string, items: Array<{actorId:string, ids:string[]}>, primary: {actorId:string,id:string}|null } | null} */
    this.geometrySelection = null;
    this._geometryFaceOverlays = [];
    /** Screen-space edge/vertex pick threshold in CSS pixels (Phase 2F.2 / 2F.3). */
    this.geometryEdgePickThresholdPx = 12;
    this.geometryVertexPickThresholdPx = 12;
    this.snapVertexPickThresholdPx = 12;
    this._snapHelperPivot = null;
    this._snapHelperSource = null;
    this._snapHelperOverlays = [];
    this._snapVertexCache = new Map();
    this._syncToken = 0;
    /** Instrumentation for Phase 2F.7C incremental sync benchmarks. */
    this.syncStats = createEmptySyncStats();

    /** @type {{ getTextureUrl:(id:string)=>string|null, getMaterialDefinition:(id:string)=>Promise<object|null>, getMeshUrl:(id:string)=>string|null } | null} */
    this.assetResolver = null;
    /**
     * Optional async (id) => CharacterDoc | null for NpcCharacter edit preview / Play.
     * Injected by GameRuntime (same hook as PlayerSpawn character binding).
     * @type {((id: string) => Promise<object|null>|object|null)|null}
     */
    this.resolveCharacter = null;

    this._raycaster = new THREE.Raycaster();
    this._pointer = new THREE.Vector2();

    this.gizmo = null;
    this.uvFaceWidget = null;
    this._createPreview = null;
    this._placementPreview = null;

    /** @type {Map<string, THREE.Camera>} Independent cameras per viewport pane */
    this._paneCameras = new Map();
    /**
     * Batch 9 — per-pane ViewHelper (perspective only).
     * @type {Map<string, import('three/addons/helpers/ViewHelper.js').ViewHelper>}
     */
    this._viewHelpers = new Map();
    /** Shared orbit focus for ViewHelper axis clicks (meters). */
    this._viewHelperCenter = new THREE.Vector3(0, 1.5, 0);
    /** Active pane id for input / Play capture (legacy `this.camera` mirrors it). */
    this.activePaneId = 'pane-0';
    this._gridPlane = 'xz';
    this._size = { width: 1, height: 1 };
    this._viewHelperDim = 128;
    this._viewHelperMargin = 8;

    /** Editor-only: preview map post-processing in perspective lit panes. */
    this.postProcessingPreview = true;
    /** Perspective+lit panes may compose; ortho/technical modes stay raw. */
    this._postProcessingMultiPane = true;
    this._postProcessing = normalizePostProcessing({ enabled: false });
    this._textureLoader = new THREE.TextureLoader();
    this._ppTextureCache = new Map();
    /** Bumped on clear so in-flight PP texture loads are discarded. */
    this._ppTextureCacheGeneration = 0;
    /** Sky scene drawn behind the level (Part D spike). Empty until content is set. */
    this.skySceneBackdrop = new SkySceneBackdrop();
    this.skyCloudSphere = this.ownsRenderer ? new SkyCloudSphere() : null;
    this.skySceneBackdrop.setCloudSphere(this.skyCloudSphere);
    /** Draft Skybox clouds for Sky Works previews; null uses the level Skybox. */
    this._skyCloudOverride = null;
    // Only the view that owns the renderer loads sky scenes, so a sky view never starts another.
    this.skySceneController = this.ownsRenderer
      ? new SkySceneController({
        backdrop: this.skySceneBackdrop,
        createView: () => new SceneView({ editMode: false, sharedRenderer: this.renderer }),
      })
      : null;
    this.postProcessingController = new PostProcessingController({
      renderer: this.renderer,
      scene: this.scene,
      resolveActorMeshes: (actorId) => this._resolveActorMeshesForPost(actorId),
      resolveLightMesh: (actorId) => this._resolveLightMeshForPost(actorId),
      resolveTexture: (assetId) => this._resolveTextureForPost(assetId),
      skyBackdrop: this.skySceneBackdrop,
    });
    /** Reflective floor character reflections without post-processing. */
    this.planarFloorReflector = new PlanarFloorReflectorManager(this.scene);

    this.atmosphere = new AtmosphereController({ scene: this.scene });
    this._atmosphereLastTime = performance.now() * 0.001;

    if (editMode) {
      this._createEditHelpers();
      this.gizmo = new BrushGizmo(this.scene);
      this.uvFaceWidget = new UvFaceWidget(this.scene);
    }
  }

  /**
   * Sky scene drawn behind the level, or null to remove it. Content is a THREE.Object3D;
   * the caller owns the object tree but the backdrop disposes it when replaced.
   */
  setSkySceneBackdrop(object3D) {
    this.skySceneBackdrop?.setContent(object3D || null);
  }

  setAssetResolver(resolver) {
    this.assetResolver = resolver || null;
    this.setSkyboxAssetResolver((id) => this.assetResolver?.getSkyboxDefinition?.(id) || null);
    this.setEnvironmentAssetResolver((assetId) => (
      this.assetResolver?.getTextureUrl?.(assetId) || null
    ));
    this.skySceneController?.setAssetResolver(this.assetResolver);
    if (this.world) this._syncSkySceneTarget(this.world);
    this.requestLevelCollisionOverlay?.();
  }

  /**
   * Picks the sky scene for this level from its Skybox (actor first, then World Settings)
   * and loads it behind the level. Runs on every world sync; the controller reloads only
   * when the sky level name changes.
   */
  _syncSkySceneTarget(world) {
    const resolve = (id) => this.assetResolver?.getSkyboxDefinition?.(id) || null;
    if (this.skySceneController) {
      this.skySceneController.setTarget(world ? activeSkySceneTarget(world, resolve) : null);
    }
    this._syncSkyClouds(world, resolve);
  }

  /**
   * Sky Works previews pass the open Skybox draft so clouds follow unsaved edits.
   * Pass null to use the level Skybox again.
   */
  setSkyCloudOverride(definition) {
    this._skyCloudOverride = definition || null;
    if (this.world) this._syncSkyClouds(this.world);
    else this._syncSkyClouds(null);
  }

  _syncSkyClouds(world, resolve = (id) => this.assetResolver?.getSkyboxDefinition?.(id) || null) {
    const clouds = this.skyCloudSphere;
    if (!clouds) return;
    let target = null;
    if (this._skyCloudOverride) {
      target = activeSkyCloudTarget(
        {
          scene: {
            skyboxAssetId: this._skyCloudOverride.id || 'sky_preview',
            skyboxRotation: 0,
            skyboxOffset: world?.scene?.skyboxOffset || 0,
          },
          actors: [],
        },
        () => this._skyCloudOverride,
      );
    } else if (world) {
      target = activeSkyCloudTarget(world, resolve);
    }
    if (!target) {
      clouds.setTextureUrl(null);
      this.skySceneBackdrop.setCloudSphere(clouds);
      return;
    }
    const url = this.assetResolver?.getTextureUrl?.(target.textureAssetId) || null;
    clouds.setOpacity(target.opacity);
    clouds.setScrollSpeed(target.scrollSpeed);
    // The sky camera already applies this level's Skybox yaw. Adding it here
    // would cancel that turn, so the cloud mesh follows the Skybox asset yaw only.
    clouds.setYawDegrees(target.rotation || 0);
    clouds.setOffsetEu(target.offset || 0);
    clouds.setTextureUrl(url, target.textureAssetId);
    if (!this.skySceneController || !activeSkySceneTarget(world, resolve)) {
      this.skySceneBackdrop.setSkyTurn(target.levelRotation || 0, target.offset || 0);
    }
    this.skySceneBackdrop.setCloudSphere(clouds);
  }

  _createEditHelpers() {
    this.setGridSize(this.gridSize);
  }

  dispose() {
    this.clearWorldMeshes();
    this._clearLevelCollisionOverlay?.();
    this.setCreatePreview(null);
    this.setPlacementPreview(null);
    this.clearSnapHelperOverlays?.();
    this.atmosphere?.dispose?.();
    this.atmosphere = null;
    if (this.gizmo) {
      this.gizmo.dispose();
      this.gizmo = null;
    }
    if (this.uvFaceWidget) {
      this.uvFaceWidget.dispose();
      this.uvFaceWidget = null;
    }
    for (const helper of this._viewHelpers.values()) {
      helper.dispose?.();
    }
    this._viewHelpers.clear();
    if (this.gridHelper) {
      this.scene.remove(this.gridHelper);
      disposeObject(this.gridHelper);
    }
    if (this._sharedCutterMaterials) {
      this._sharedCutterMaterials.fill.dispose();
      this._sharedCutterMaterials.line.dispose();
      this._sharedCutterMaterials = null;
    }
    this.planarFloorReflector?.dispose();
    this.planarFloorReflector = null;
    this.postProcessingController?.dispose();
    this.postProcessingController = null;
    this.skySceneController?.dispose();
    this.skySceneController = null;
    this.skyCloudSphere?.dispose();
    this.skyCloudSphere = null;
    this.skySceneBackdrop?.dispose();
    this._clearPpTextureCache();
    this.worldEnvironment?.dispose?.();
    this.worldEnvironment = null;
    this._studioEnv = null;
    this.scene.environment = null;
    this._paneCameras.clear();
    // A shared renderer belongs to the owning view, which disposes it.
    this._contextGuard?.dispose();
    if (this.ownsRenderer) {
      this.renderer.dispose();
      releaseDetachedContext(this.renderer);
    }
  }
}

const SCENE_VIEW_METHOD_SOURCES = [
  SceneSettingsMethods,
  ViewportRenderingMethods,
  ActorSyncMethods,
  GeometryVisualMethods,
  ModularPieceVisualMethods,
  StaticMeshVisualMethods,
  NpcCharacterVisualMethods,
  LightEnvironmentVisualMethods,
  SelectionGizmoMethods,
  PickingMethods,
  SnapHelperMethods,
  CreatePreviewMethods,
  UvEditMethods,
  RenderQualityMethods,
  LevelCollisionOverlayMethods,
];

installMethods(SceneView, SCENE_VIEW_METHOD_SOURCES);

// Method modules are copied onto the prototype once; re-bind on HMR so Game View /
// picking fixes apply without a full browser restart.
if (import.meta.hot) {
  import.meta.hot.accept([
    './sceneView/sceneSettings.js',
    './sceneView/viewportRendering.js',
    './viewport/viewportDisplay.js',
    './sceneView/actorSync.js',
    './sceneView/geometryVisuals.js',
    './sceneView/modularPieceVisuals.js',
    './sceneView/staticMeshVisuals.js',
    './sceneView/npcCharacterVisuals.js',
    './sceneView/lightEnvironmentVisuals.js',
    './sceneView/selectionGizmos.js',
    './sceneView/picking.js',
    './sceneView/snapHelper.js',
    './sceneView/createPreviews.js',
    './sceneView/uvEdit.js',
    './sceneView/renderQuality.js',
    './sceneView/levelCollisionOverlay.js',
  ], async () => {
    const [
      sceneSettings,
      viewportRendering,
      viewportDisplay,
      actorSync,
      geometryVisuals,
      modularPieceVisuals,
      staticMeshVisuals,
      npcCharacterVisuals,
      lightEnvironmentVisuals,
      selectionGizmos,
      picking,
      snapHelper,
      createPreviews,
      uvEdit,
      renderQuality,
      levelCollisionOverlay,
    ] = await Promise.all([
      import('./sceneView/sceneSettings.js'),
      import('./sceneView/viewportRendering.js'),
      import('./viewport/viewportDisplay.js'),
      import('./sceneView/actorSync.js'),
      import('./sceneView/geometryVisuals.js'),
      import('./sceneView/modularPieceVisuals.js'),
      import('./sceneView/staticMeshVisuals.js'),
      import('./sceneView/npcCharacterVisuals.js'),
      import('./sceneView/lightEnvironmentVisuals.js'),
      import('./sceneView/selectionGizmos.js'),
      import('./sceneView/picking.js'),
      import('./sceneView/snapHelper.js'),
      import('./sceneView/createPreviews.js'),
      import('./sceneView/uvEdit.js'),
      import('./sceneView/renderQuality.js'),
      import('./sceneView/levelCollisionOverlay.js'),
    ]);
    // Re-import so viewportRendering picks up the current display-mode helpers.
    void viewportDisplay;
    installMethods(SceneView, [
      sceneSettings.SceneSettingsMethods,
      viewportRendering.ViewportRenderingMethods,
      actorSync.ActorSyncMethods,
      geometryVisuals.GeometryVisualMethods,
      modularPieceVisuals.ModularPieceVisualMethods,
      staticMeshVisuals.StaticMeshVisualMethods,
      npcCharacterVisuals.NpcCharacterVisualMethods,
      lightEnvironmentVisuals.LightEnvironmentVisualMethods,
      selectionGizmos.SelectionGizmoMethods,
      picking.PickingMethods,
      snapHelper.SnapHelperMethods,
      createPreviews.CreatePreviewMethods,
      uvEdit.UvEditMethods,
      renderQuality.RenderQualityMethods,
      levelCollisionOverlay.LevelCollisionOverlayMethods,
    ]);
  });
}
