// Methods of SceneView, grouped by concern. Attached to SceneView.prototype in SceneView.js.
import * as THREE from 'three';
import { syncCameraAtmosphereLayer } from '../atmosphere/AtmosphereController.js';
import { ViewHelper } from 'three/addons/helpers/ViewHelper.js';
import { isEffectivelyVisible, isEffectivelyLocked } from '../../core/hierarchy.js';
import { isActorAuthoringLayerVisible, isActorAuthoringLayerLocked } from '../../core/authoringLayers.js';
import { setLensflarePerspectiveVisible } from '../createThreeLight.js';
import { applyLensflareWallOcclusion } from '../lensflareOcclusion.js';
import { tickEnvironmentVisuals } from '../createThreeEnvironment.js';
import {
  applyDisplayMode,
  restoreDisplayMode,
  ensureEdgesOverlay,
  participatesInViewportDisplay,
} from '../viewport/viewportDisplay.js';
import { createPaneCamera, applyPanePose, updateOrthoFrustum, updatePerspectiveAspect, gridPlaneForCameraMode } from '../viewport/viewportCameras.js';
import {
  isOrthographicMode,
  normalizeCameraMode,
  resolvePaneShowFog,
  resolvePaneShowMist,
  resolvePaneShowPostProcessing,
  resolvePaneShowLensflare,
  resolvePaneShowGrid,
  resolvePaneGameView,
  resolvePaneShowFlag,
} from '../viewport/viewportPrefs.js';
import { paneScissorFromDomRect } from '../viewport/paneScissor.js';
import { clampGameViewHide, gameViewAllowsHelper } from '../viewport/gameViewHide.js';
import { suppressFog } from '../viewport/fogSuppress.js';
import { sizeLightIcons } from './lightIcons.js';
import { runInShadowFrame } from './shadowFrameGate.js';
import { fitDirectionalShadowCameras } from '../directionalShadowFit.js';
import { setEnvironmentSurfacesPerspectiveVisible, DEFAULT_VIEWPORT_COLORS, hideViewHelperNegativeAxes } from './shared.js';

export class ViewportRenderingMethods {
  /**
   * Unreal-style Game View (G): hide editor-only helpers (light icons, grid,
   * create ghosts, tool overlays) while keeping authored meshes, real lights,
   * and the current selection chrome (gizmo / bounds / tint).
   */
  setGameView(enabled) {
    this.gameView = Boolean(enabled);
    this._applyEditorOverlayVisibility();
    this._syncAmbientFromWorld();
  }

  toggleGameView() {
    this.setGameView(!this.gameView);
    return this.gameView;
  }

  /** Editor helpers (lights, grid, tool ghosts) — off in Game View and Play. */
  _showEditorOverlays() {
    return this.editMode && !this.gameView;
  }

  /** True when Game View is allowed to keep this helper visible. */
  _gameViewShows(kind) {
    return gameViewAllowsHelper({
      editMode: this.editMode,
      gameView: this.gameView,
      hide: this.gameViewHide,
      kind,
    });
  }

  setGameViewHide(hide) {
    this.gameViewHide = clampGameViewHide(hide);
    this._applyEditorOverlayVisibility();
    this._syncAmbientFromWorld?.();
  }

  /** Selection gizmo / bounds / tint stay in edit mode even during Game View. */
  _showSelectionChrome() {
    return this.editMode;
  }

  _applyEditorOverlayVisibility() {
    const showSelection = this._showSelectionChrome();
    const showMeasuring = this._gameViewShows('measuring');
    if (this.scene) {
      this.scene.userData.bbShowEditorOverlays = showMeasuring;
      const scaleMarks = this.scene.getObjectByName?.('bbScaleMarks');
      if (scaleMarks) scaleMarks.visible = showMeasuring;
    }
    if (this.gridHelper) {
      // Grid visibility is the pane Grid button, not Game View.
      this.gridHelper.visible = this.editMode && this.showGrid !== false;
    }
    this._applyLevelCollisionVisibility?.();
    if (this.gizmo) {
      this.gizmo.setVisible(
        showSelection && !this._uvEditMode && this.selectedActorIds.length > 0,
      );
    }
    this.refreshUvFaceWidget?.();
    if (this._createPreview) this._createPreview.visible = this._gameViewShows('createPreview');
    if (this._surfaceHighlight) {
      this._surfaceHighlight.visible = this._gameViewShows('surfaceHighlight');
    }
    for (const helper of this._selectionHelpers) {
      if (helper) {
        helper.visible = showSelection && this.selectionBoundsVisible !== false;
      }
    }
    for (const overlay of this._objectHighlightOverlays || []) {
      if (overlay) overlay.visible = showSelection;
    }
    for (const overlay of this._surfaceHighlightOverlays || []) {
      if (!overlay) continue;
      overlay.visible = overlay.userData?.bbSelectionChrome
        ? showSelection
        : this._gameViewShows('surfaceHighlight');
    }
    for (const overlay of this._geometryFaceOverlays) {
      if (overlay) overlay.visible = this._gameViewShows('geometryFaces');
    }
    for (const entry of this._actorMeshes.values()) {
      entry.group?.traverse((obj) => {
        // Brush outlines belong to the View mode: applyDisplayMode turns them on
        // for Solid+Edges / Wireframe only. Forcing them visible here made them
        // show as white lines along wall corners in Lit.
        if (obj.userData?.viewportEdgesOverlay) {
          obj.visible = false;
          return;
        }
        // Selection tint overlays are editorOnly but must survive Game View.
        if (obj.userData?.bbSelectionChrome) {
          obj.visible = showSelection;
          return;
        }
        // Subtract fill / edges honor the pane Show flags when overlays are on.
        if (obj.userData?.brushOperation === 'subtract') {
          obj.visible = this._gameViewShows('subtractFill') && this.subtractFillVisible !== false;
          return;
        }
        if (obj.userData?.brushOperation === 'subtract-edges') {
          obj.visible = this._gameViewShows('subtractEdges') && this.subtractEdgesVisible !== false;
          return;
        }
        if (obj.userData?.bbCollisionHelper) {
          obj.visible = this._gameViewShows('collision') && this.showCollision !== false;
          return;
        }
        if (obj.userData?.editorOnly) {
          obj.visible = this._gameViewShows(this._paneHelperKind(obj))
            && this._paneHelperKindVisible(obj);
        }
      });
    }
    this._applyLightHelpersVisibility();
  }

  /**
   * Per-pane helper kinds (Lights, Player Start, …). Untagged editor-only
   * overlays stay on whenever Game View is off.
   */
  _paneHelperKind(obj) {
    let cur = obj;
    while (cur) {
      const d = cur.userData || {};
      if (d.bbLightGizmo || d.bbLightIcon || d.bbLightHelper) return 'lights';
      if (d.bbPlayerStart) return 'playerStart';
      if (d.bbCharacterPreview) return 'characters';
      if (d.bbParticleHandle) return 'particles';
      if (d.bbEnvironmentHandle) return 'environmentHandles';
      if (d.bbFolderHandle) return 'folders';
      cur = cur.parent;
    }
    return 'otherHelpers';
  }

  _paneHelperKindVisible(obj) {
    const kind = this._paneHelperKind(obj);
    if (kind === 'lights') return this.lightHelpersVisible !== false;
    if (kind === 'playerStart') return this.showPlayerStart !== false;
    if (kind === 'characters') return this.showCharacters !== false;
    if (kind === 'particles') return this.showParticles !== false;
    if (kind === 'environmentHandles') return this.showEnvironmentHandles !== false;
    if (kind === 'folders') return this.showFolders !== false;
    return true;
  }

  /** Apply this pane's Show flags, then refresh helper visibility for the scissor. */
  _applyPaneShowFlags(pane) {
    this.lightHelpersVisible = resolvePaneShowFlag(pane, 'showLights');
    this.showPlayerStart = resolvePaneShowFlag(pane, 'showPlayerStart');
    this.showCharacters = resolvePaneShowFlag(pane, 'showCharacters');
    this.showParticles = resolvePaneShowFlag(pane, 'showParticles');
    this.showEnvironmentHandles = resolvePaneShowFlag(pane, 'showEnvironmentHandles');
    this.showFolders = resolvePaneShowFlag(pane, 'showFolders');
    this.subtractFillVisible = resolvePaneShowFlag(pane, 'showSubtractFill');
    this.subtractEdgesVisible = resolvePaneShowFlag(pane, 'showSubtractEdges');
    this.showCollision = resolvePaneShowFlag(pane, 'showCollision');
    this.selectionBoundsVisible = resolvePaneShowFlag(pane, 'showSelectionBounds');
    this._applyEditorOverlayVisibility();
  }

  setEditMode(editMode) {
    this.editMode = editMode;
    if (!editMode) this.gameView = false;
    this._syncAmbientFromWorld();
    this._applyEditorOverlayVisibility();
    this.applyEditorVisibilityFilters();
    this.requestLevelCollisionOverlay?.();
  }

  /**
   * Push editor-only authoring-layer filters and refresh group.visible without rebuild.
   * @param {{ hidden?: Set|string[], locked?: Set|string[], solo?: object }|null} layerUi
   */
  setLayerUi(layerUi) {
    this.layerUi = layerUi || null;
    this.applyEditorVisibilityFilters();
  }

  /**
   * Edit mode: authored hierarchy visibility ∧ authoring-layer filters.
   * Play mode: authored hierarchy visibility only.
   */
  _isActorEditorVisible(actor, world = actor?.world || this.world) {
    if (!actor) return false;
    if (!isEffectivelyVisible(actor, world)) return false;
    if (!this.editMode) return true;
    return isActorAuthoringLayerVisible(actor, world, this.layerUi);
  }

  _isActorEditorLocked(actor, world = actor?.world || this.world) {
    if (!actor) return false;
    if (isEffectivelyLocked(actor, world)) return true;
    if (!this.editMode) return false;
    return isActorAuthoringLayerLocked(actor, world, this.layerUi);
  }

  /** Lightweight visibility pass — never rebuilds meshes / CSG. */
  applyEditorVisibilityFilters(world = this.world) {
    for (const entry of this._actorMeshes.values()) {
      const actor = entry?.actor || world?.getActor?.(entry?.group?.userData?.actorId);
      if (!entry?.group || !actor) continue;
      // NpcCharacter visuals are edit-only; Play spawns its own looping/ragdoll meshes.
      if (!this.editMode && actor.getComponent?.('NpcCharacter')) {
        entry.group.visible = false;
        continue;
      }
      entry.group.visible = this._isActorEditorVisible(actor, world || actor.world);
    }
    this._applyLevelCollisionActorVisibility?.(world);
  }

  /**
   * Keep drawing-buffer density matched to on-screen size.
   * EditorShell uses CSS `transform: scale(uiScale)`, so layout clientWidth is
   * smaller than the painted size when UI scale > 100% — boost pixelRatio.
   */
  _applyOutputPixelRatio() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const ui = Number.isFinite(this._uiScale) && this._uiScale > 0 ? this._uiScale : 1;
    // Cap so 150% UI × 2 DPR does not explode VRAM; the quality preset can lower it further.
    const cap = Math.min(3, this.getRenderQualityBudget().pixelRatioCap);
    this.renderer.setPixelRatio(Math.min(dpr * ui, cap));
  }

  /**
   * @param {number} width layout CSS px (shell.clientWidth)
   * @param {number} height layout CSS px (shell.clientHeight)
   * @param {{ uiScale?: number }} [options]
   */
  setSize(width, height, options = {}) {
    if (width <= 0 || height <= 0) return;
    if (options.uiScale != null) {
      const next = Number(options.uiScale);
      if (Number.isFinite(next) && next > 0) this._uiScale = next;
    }
    this._size.width = width;
    this._size.height = height;
    if (this.camera.isPerspectiveCamera) {
      this.camera.aspect = width / height;
      this.camera.updateProjectionMatrix();
    } else if (this.camera.isOrthographicCamera) {
      const frustum = this.camera.userData.frustumSize
        || Math.abs(this.camera.top - this.camera.bottom)
        || 12;
      updateOrthoFrustum(this.camera, frustum, width / height);
    }
    this._applyOutputPixelRatio();
    this.renderer.setSize(width, height, false);
    this.postProcessingController?.setSize(width, height);
  }

  /**
   * Ensure a camera exists for a pane. Recreates when camera mode changes.
   * @returns {THREE.Camera}
   */
  ensurePaneCamera(paneId, cameraMode, paneState = null) {
    const mode = normalizeCameraMode(cameraMode);
    let cam = this._paneCameras.get(paneId);
    if (!cam || cam.userData.viewportMode !== mode) {
      if (cam) {
        // Drop old camera; not added to scene.
        this._paneCameras.delete(paneId);
      }
      const aspect = this._size.width / Math.max(this._size.height, 1);
      cam = createPaneCamera(mode, aspect);
      this._paneCameras.set(paneId, cam);
      if (paneState) applyPanePose(cam, { ...paneState, cameraMode: mode });
    }
    // Atmosphere lives on a dedicated layer — ortho cameras must never enable it.
    syncCameraAtmosphereLayer(cam, mode === 'perspective' && !cam.isOrthographicCamera);
    return cam;
  }

  getPaneCamera(paneId) {
    return this._paneCameras.get(paneId) || null;
  }

  /**
   * Promote a pane camera to `this.camera` so Play capture / legacy paths stay valid.
   */
  setActivePaneCamera(paneId, cameraMode, paneState = null) {
    const cam = this.ensurePaneCamera(paneId, cameraMode, paneState);
    this.activePaneId = paneId;
    this.camera = cam;
    return cam;
  }

  /** Update projection for a pane from its CSS pixel rect inside the canvas. */
  updatePaneCameraProjection(camera, rect) {
    if (!camera || !rect || rect.width <= 0 || rect.height <= 0) return;
    // Screen-pixel editor helpers (light icons, pick targets) need this pane's real height.
    camera.userData.screenHeightPx = rect.height;
    const aspect = rect.width / rect.height;
    if (camera.isPerspectiveCamera) {
      updatePerspectiveAspect(camera, aspect);
    } else if (camera.isOrthographicCamera) {
      const frustum = camera.userData.frustumSize
        || Math.abs(camera.top - camera.bottom)
        || 12;
      updateOrthoFrustum(camera, frustum, aspect);
    }
  }

  _ensureActorEdgesOverlays() {
    for (const entry of this._actorMeshes.values()) {
      entry.group?.traverse((obj) => {
        if (obj.isMesh && obj.geometry && participatesInViewportDisplay(obj)) {
          ensureEdgesOverlay(obj, entry.group);
        }
      });
    }
  }

  /**
   * Render multiple panes with scissor. Shared scene — no duplicated geometry.
   * @param {Array<{ paneId: string, rect: {x:number,y:number,width:number,height:number}, cameraMode: string, displayMode: string, paneState?: object }>} panes
   * Rects use top-left CSS pixel origin (DOM); converted to WebGL bottom-left.
   */
  renderViewports(panes) {
    // One frame: shadow maps refresh once, however many sub-renders (panes, composer, planar) follow.
    return runInShadowFrame(this.renderer, () => this._renderViewportsFrame(panes));
  }

  _renderViewportsFrame(panes) {
    if (!Array.isArray(panes) || panes.length === 0) {
      this.render(this.camera);
      return;
    }
    fitDirectionalShadowCameras(this.scene);

    this._syncRenderQuality();
    this._updateFogDrift();
    const dt = this._atmosphereDt();
    this.skySceneBackdrop?.tickClouds?.(dt);

    // Three.js setViewport/setScissor take CSS/logical pixels and multiply by
    // pixelRatio internally — do NOT pre-scale by DPR (double-scale breaks HiDPI).
    const canvasH = this._size.height || 1;
    const fullW = Math.max(1, Math.round(this._size.width || 1));
    const fullH = Math.max(1, Math.round(this._size.height || 1));
    // Edges overlays are only needed for wireframe / solid-edges display modes.
    const needsEdges = panes.some((p) => {
      const m = p.displayMode || 'lit';
      return m === 'wireframe' || m === 'solid-edges';
    });
    if (needsEdges) this._ensureActorEdgesOverlays();

    const renderer = this.renderer;
    const lights = [this.ambient, this.editFill, this.editFill2];
    const paneCount = panes.length;

    // Shared scene fog/background are authored World state — never mutate the
    // authored objects; only swap scene references per pane and restore afterward.
    const authoredFog = this.scene.fog;
    const authoredBackground = this.scene.background;
    const authoredBgIntensity = this.scene.backgroundIntensity;
    const authoredBgBlurriness = this.scene.backgroundBlurriness;
    if (!this._editorClearColor) {
      this._editorClearColor = new THREE.Color(DEFAULT_VIEWPORT_COLORS.background);
    } else {
      this._editorClearColor.setHex(DEFAULT_VIEWPORT_COLORS.background);
    }
    const prevToneMapping = renderer.toneMapping;
    const prevExposure = renderer.toneMappingExposure;
    const prevAutoClear = renderer.autoClear;
    const prevScissorTest = renderer.getScissorTest();

    renderer.setScissorTest(true);

    // Multi-pane: regenerate shadow maps once, then reuse for remaining scissors.
    // Lights and casters are shared — per-pane shadow rebuilds are redundant.
    const shadowMap = renderer.shadowMap;
    const prevShadowAuto = shadowMap?.autoUpdate;
    let shadowsDrawn = false;
    let lastPerspectiveVisible = null;
    // Environment ticks once per frame (not once per pane).
    const quality = this.getRenderQualityBudget();
    tickEnvironmentVisuals(this.scene, undefined, {
      renderer,
      maxRealtimeProbeCaptures: quality.realtimeProbeCaptures,
    });
    this.planarFloorReflector?.sync(renderer, {
      camera: this.camera,
      playMode: !this.editMode,
      ...this._planarQualityOptions(quality),
      resolveActorMeshes: (id) => this._resolveActorMeshesForPost(id),
    });

    // Pane "Show Fog" off hides fog by zeroing it, not by nulling scene.fog: changing
    // the fog object makes Three re-resolve every material's program on each pane.
    let restoreFog = null;
    const clearFogSuppression = () => {
      restoreFog?.();
      restoreFog = null;
    };

    try {
      for (const pane of panes) {
        const rect = pane.rect;
        if (!rect || rect.width <= 0 || rect.height <= 0) continue;

        const cam = this.ensurePaneCamera(pane.paneId, pane.cameraMode, pane.paneState);
        this.updatePaneCameraProjection(cam, rect);

        const scissor = paneScissorFromDomRect(rect, canvasH);
        renderer.setViewport(scissor.x, scissor.y, scissor.width, scissor.height);
        renderer.setScissor(scissor.x, scissor.y, scissor.width, scissor.height);

        // Per-pane Game View: hide editor helpers for this scissor only.
        const wantGameView = resolvePaneGameView(pane);
        if (this.gameView !== wantGameView) {
          this.setGameView(wantGameView);
        }
        this._applyPaneShowFlags(pane);

        const wantGrid = this.editMode && resolvePaneShowGrid(pane);
        if (this.gridHelper) {
          this.gridHelper.visible = wantGrid;
          if (wantGrid) this._applyGridPlane(gridPlaneForCameraMode(pane.cameraMode));
        }

        // Axis gizmo screen size follows this pane’s camera; face-resize stays object-sized.
        this.gizmo?.updateScreenScale?.(cam);
        this.uvFaceWidget?.updateScreenScale?.(cam);
        sizeLightIcons(this.root, cam, this.lightIconSizePx);

        const displayState = applyDisplayMode(this.scene, lights, pane.displayMode || 'lit');
        const ortho = isOrthographicMode(pane.cameraMode) || cam?.isOrthographicCamera;
        // Pane Show Fog is independent of World Settings. Ortho defaults off in prefs;
        // atmosphere stays perspective-only even if ortho fog is forced on.
        // Mist follows World Settings (always on in edit preview); Show → Fog is distance fog.
        const wantFog = resolvePaneShowFog(pane);
        const wantMist = resolvePaneShowMist(pane);
        const showAtmosphere = wantFog && !ortho;
        const wantPp = resolvePaneShowPostProcessing(pane);
        const wantLensflare = resolvePaneShowLensflare(pane) && !ortho;
        const usePostProcess = this._shouldUsePostProcessing({
          cameraMode: pane.cameraMode,
          displayMode: pane.displayMode,
          paneCount,
          showPostProcessing: wantPp,
        });

        this.scene.fog = authoredFog;
        if (!wantFog) restoreFog = suppressFog(authoredFog);
        // Ortho / isometric construction views use the editor clear color — not the
        // level-authored background (that stays on perspective + Play).
        if (ortho) {
          this.scene.background = this._editorClearColor;
          this.scene.backgroundIntensity = 1;
          this.scene.backgroundBlurriness = 0;
        } else {
          this.scene.background = authoredBackground;
          this.scene.backgroundIntensity = authoredBgIntensity;
          this.scene.backgroundBlurriness = authoredBgBlurriness;
        }
        syncCameraAtmosphereLayer(cam, showAtmosphere);
        this.atmosphere?.setPaneMistVisible?.(wantMist);
        this.atmosphere?.setPerspectiveVisible?.(showAtmosphere);
        // Show → Flare (and ortho) — per pane, like Mist. Then hide flares behind walls
        // (raycast; sprites stay depthTest:false so soft discs do not crescent).
        setLensflarePerspectiveVisible(this.scene, wantLensflare);
        if (wantLensflare) applyLensflareWallOcclusion(this.scene, cam);
        // Sky / env surfaces: only re-traverse when perspective↔ortho flips.
        const perspectiveVisible = !ortho;
        if (lastPerspectiveVisible !== perspectiveVisible) {
          this.worldEnvironment?.setPerspectiveVisible?.(perspectiveVisible);
          setEnvironmentSurfacesPerspectiveVisible(this.scene, perspectiveVisible);
          this._syncPlaceableSkyPrecedence();
          lastPerspectiveVisible = perspectiveVisible;
        }
        if (showAtmosphere) {
          this._bindVolumetricSun?.();
          this.atmosphere?.update?.(cam, dt);
        }

        const updateShadows = !shadowsDrawn;
        try {
          this._drawScene(cam, {
            usePostProcess,
            atmosphere: showAtmosphere,
            scissor: usePostProcess ? scissor : null,
            tickEnvironment: false,
            updateShadows,
          });
          shadowsDrawn = true;
        } catch (err) {
          console.error('[BloodBound] viewport pane render failed', err);
        } finally {
          clearFogSuppression();
          this.scene.fog = authoredFog;
          this.scene.background = authoredBackground;
          this.scene.backgroundIntensity = authoredBgIntensity;
          this.scene.backgroundBlurriness = authoredBgBlurriness;
          restoreDisplayMode(displayState);
        }

        // Axis ViewHelper — perspective panes only; after scene draw so depth clears locally.
        if (
          this._gameViewShows('viewHelper')
          && !isOrthographicMode(pane.cameraMode)
          && !cam?.isOrthographicCamera
        ) {
          this._renderViewHelperForPane(pane.paneId || pane.id, cam, scissor, dt);
        }
      }
    } finally {
      if (shadowMap) {
        shadowMap.autoUpdate = prevShadowAuto;
      }
      clearFogSuppression();
      this.scene.fog = authoredFog;
      this.scene.background = authoredBackground;
      this.scene.backgroundIntensity = authoredBgIntensity;
      this.scene.backgroundBlurriness = authoredBgBlurriness;
      this.worldEnvironment?.setPerspectiveVisible?.(true);
      setLensflarePerspectiveVisible(this.scene, true);
      setEnvironmentSurfacesPerspectiveVisible(this.scene, true);
      // Play / next single draw should see authored mist again (pane chip is per-scissor only).
      this.atmosphere?.setPaneMistVisible?.(true);
      // Leave Game View matching the active pane for picking / helpers between frames.
      const active = panes.find((p) => (p.paneId || p.id) === this.activePaneId) || panes[0];
      const activeGameView = resolvePaneGameView(active);
      if (this.gameView !== activeGameView) this.setGameView(activeGameView);
      this._applyPaneShowFlags(active);
      renderer.toneMapping = prevToneMapping;
      renderer.toneMappingExposure = prevExposure;
      renderer.autoClear = prevAutoClear;
      renderer.setScissorTest(prevScissorTest);
      renderer.setViewport(0, 0, fullW, fullH);
      renderer.setScissor(0, 0, fullW, fullH);
      // Keep composer buffers matched to the full canvas between frames.
      this.postProcessingController?._syncComposerBuffers?.();
    }
  }

  render(camera = this.camera) {
    return runInShadowFrame(this.renderer, () => this._renderFrame(camera));
  }

  _renderFrame(camera) {
    fitDirectionalShadowCameras(this.scene);
    this._syncRenderQuality();
    this._updateFogDrift();
    const dt = this._atmosphereDt();
    this.skySceneBackdrop?.tickClouds?.(dt);
    const ortho = Boolean(camera?.isOrthographicCamera);
    // Play / single-canvas path: always use authored fog + atmosphere in perspective.
    const showAtmosphere = !ortho;
    syncCameraAtmosphereLayer(camera, showAtmosphere);
    this.atmosphere?.setPaneMistVisible?.(true);
    this.atmosphere?.setPerspectiveVisible?.(showAtmosphere);
    this.worldEnvironment?.setPerspectiveVisible?.(!ortho);
    setLensflarePerspectiveVisible(this.scene, !ortho);
    if (!ortho) applyLensflareWallOcclusion(this.scene, camera);
    setEnvironmentSurfacesPerspectiveVisible(this.scene, !ortho);
    this._syncPlaceableSkyPrecedence();
    if (showAtmosphere) {
      this._bindVolumetricSun?.();
      this.atmosphere?.update?.(camera, dt);
    }
    this.renderer.setScissorTest(false);
    const fullW = Math.max(1, Math.round(this._size.width || 1));
    const fullH = Math.max(1, Math.round(this._size.height || 1));
    this.renderer.setViewport(0, 0, fullW, fullH);
    camera.userData.screenHeightPx = fullH;
    this.gizmo?.updateScreenScale?.(camera);
    this.uvFaceWidget?.updateScreenScale?.(camera);
    // Light bulb icons are editor-only; skip the traverse in Play.
    if (this.editMode) sizeLightIcons(this.root, camera, this.lightIconSizePx);
    const usePostProcess = this._shouldUsePostProcessing({
      cameraMode: ortho ? 'top' : 'perspective',
      displayMode: 'lit',
      paneCount: 1,
      showPostProcessing: true,
    });
    this._drawScene(camera, { usePostProcess, atmosphere: showAtmosphere, scissor: null });
    if (this._gameViewShows('viewHelper') && !ortho) {
      this._renderViewHelperForPane(
        this.activePaneId || 'pane-0',
        camera,
        { x: 0, y: 0, width: fullW, height: fullH },
        dt,
      );
    }
  }

  /** Sync ViewHelper orbit focus from OrbitControls target (meters). */
  setViewHelperCenter(x, y, z) {
    if (x && typeof x === 'object') {
      this._viewHelperCenter.set(x.x, x.y, x.z);
    } else {
      this._viewHelperCenter.set(Number(x) || 0, Number(y) || 0, Number(z) || 0);
    }
  }

  _ensureViewHelper(paneId, camera) {
    let helper = this._viewHelpers.get(paneId);
    if (!helper) {
      helper = new ViewHelper(camera, this.canvas);
      helper.setLabels?.('X', 'Y', 'Z');
      // Three.js ViewHelper draws -X/-Y/-Z as black sprites at opacity 0.2.
      // Against the grid they read as soft alpha-circle artifacts — hide them.
      hideViewHelperNegativeAxes(helper);
      this._viewHelpers.set(paneId, helper);
    } else {
      helper.camera = camera;
    }
    helper.center.copy(this._viewHelperCenter);
    return helper;
  }

  /**
   * Draw ViewHelper in the bottom-right of a pane scissor (CSS px, WebGL bottom-left).
   */
  _renderViewHelperForPane(paneId, camera, scissor, dt = 0) {
    if (!camera || !scissor || !this.canvas) return;
    const helper = this._ensureViewHelper(paneId, camera);
    const dim = this._viewHelperDim;
    const margin = this._viewHelperMargin;
    const left = Math.max(0, scissor.x + scissor.width - dim - margin);
    const bottom = Math.max(0, scissor.y + margin);
    helper.location = {
      top: null,
      left,
      right: 0,
      bottom,
    };
    if (helper.animating) helper.update(dt || 1 / 60);
    // Scissor MUST be the helper corner only so clearDepth stays local.
    // autoClear must stay false: ViewHelper already clearDepth()s, and enabling
    // autoClear would wipe the corner color buffer to black (opaque black box).
    const renderer = this.renderer;
    const prevScissorTest = renderer.getScissorTest();
    const prevAutoClear = renderer.autoClear;
    renderer.setScissorTest(true);
    renderer.setScissor(left, bottom, dim, dim);
    renderer.setViewport(left, bottom, dim, dim);
    renderer.autoClear = false;
    helper.render(renderer);
    renderer.autoClear = prevAutoClear;
    renderer.setScissorTest(prevScissorTest);
  }

  /**
   * Route a pointer event to the ViewHelper for the pane under the cursor.
   * @returns {boolean} true if the helper consumed the click
   */
  handleViewHelperClick(event, paneId, camera, paneScissor) {
    if (!this._gameViewShows('viewHelper') || !camera || camera.isOrthographicCamera) {
      return false;
    }
    if (!paneScissor) return false;
    const helper = this._ensureViewHelper(paneId || this.activePaneId || 'pane-0', camera);
    const dim = this._viewHelperDim;
    const margin = this._viewHelperMargin;
    helper.location = {
      top: null,
      left: Math.max(0, paneScissor.x + paneScissor.width - dim - margin),
      right: 0,
      bottom: Math.max(0, paneScissor.y + margin),
    };
    helper.center.copy(this._viewHelperCenter);
    return Boolean(helper.handleClick(event));
  }
}
