import { useEffect, useRef } from 'react';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import {
  ASSET_DRAG_MIME_SKYBOX,
  ASSET_DRAG_MIME_TEXTURE,
} from '../../assets/assetCatalog.js';
import { SceneView } from '../../runtime/SceneView.js';
import {
  applySkyboxDefinition,
  setPreviewSkyRotation,
} from '../../runtime/previewSky.js';
import { createPreviewCameraRig } from '../preview/previewCameraRig.js';
import { PREVIEW_VIEWPORT_STORAGE } from '../preview/previewMultiViewport.js';
import { usePreviewMultiViewport } from '../preview/usePreviewMultiViewport.js';
import { ViewportLayout } from '../viewport/ViewportLayout.jsx';
import { useViewportScaleMarks } from '../viewport/useViewportScaleMarks.js';
import { useEditor } from '../EditorContext.jsx';
import { useEditorSettings } from '../EditorSettingsContext.jsx';
import { useAssetBrowser } from '../assets/AssetBrowserContext.jsx';
import {
  clearSkyScenePlacementGhost,
  dataTransferHasSkyScenePlaceable,
  resolveSkySceneSurfacePose,
  setSkyScenePreviewBridge,
  skyScenePlaceableFromDataTransfer,
  updateSkyScenePlacementGhost,
} from './skyScenePreviewPlacement.js';
import {
  applySkyScenePreviewClipPlanes,
  attachSkyScenePreviewLookHelpers,
  createSkyScenePreviewLookHelpers,
  ensureSkySceneViewportFraming,
  SKY_SCENE_PREVIEW_CLOUD_SCALE,
  skyScenePreviewHomePose,
} from './skyScenePreviewLookHelpers.js';
import { skyWorksPreviewOpenPrefs } from './skyWorksPreviewViewport.js';
import {
  beginSkySceneGizmoDrag,
  endSkySceneGizmoDrag,
  moveSkySceneGizmoDrag,
  pickSkySceneActor,
  syncSkyScenePreviewGizmo,
} from './skyScenePreviewEdit.js';

/**
 * Live Level-world preview while a sky scene session is open.
 * Own multi-viewport prefs (meter SceneView) — not shared with Skybox look Preview.
 * Supports Level-like Asset Viewer mesh/prefab drops (surface pose + placement ghost),
 * and Level Select gizmo editing (W move · E rotate · R scale · LMB pick / drag).
 * Look spheres + wireframe sky dome are meter-sized so scale stays put on mesh drop.
 */
export function SkySceneWorkspacePreview({ definition = null, mapSession = null }) {
  const editor = useEditor();
  const {
    runtimeRef,
    gridSize,
    gridSnap,
    mode,
    transformMode,
    gizmoSpace,
    pivotEditMode,
    scaleHandleStyle,
  } = editor;
  const world = mapSession?.world ?? editor.world;
  const revision = mapSession?.revision ?? editor.revision;
  const selectedActorIds = mapSession?.selectedActorIds ?? editor.selectedActorIds;
  const placeMeshAsset = mapSession?.placeMeshAsset ?? editor.placeMeshAsset;
  const placePrefabAsset = mapSession?.placePrefabAsset ?? editor.placePrefabAsset;
  const placeParticleAsset = mapSession?.placeParticleAsset ?? null;
  const selectActor = mapSession?.selectActor ?? editor.selectActor;
  const duplicateSelected = mapSession?.duplicateSelected ?? editor.duplicateSelected;
  const previewActorPositions = mapSession?.previewActorPositions ?? editor.previewActorPositions;
  const previewActorLocalTransforms = mapSession?.previewActorLocalTransforms ?? editor.previewActorLocalTransforms;
  const commitTransforms = mapSession?.commitTransforms ?? editor.commitTransforms;
  const mapReady = Boolean(mapSession?.world);
  const { registry, setStatus } = useAssetBrowser();
  const { settings } = useEditorSettings();
  const multiVp = usePreviewMultiViewport(PREVIEW_VIEWPORT_STORAGE.skyScene);
  const multiVpHost = multiVp.hostAccess;
  const flyRef = useRef({
    speed: 4.5,
    boost: 2.75,
  });
  useEffect(() => {
    flyRef.current = {
      // Level free-fly: cameraFlySpeed is stored as 450 → 4.5 scene units/sec (* 0.01).
      speed: (Number(settings?.cameraFlySpeed) || 450) * 0.01,
      boost: Number(settings?.cameraFlyBoost) || 2.75,
    };
  }, [settings?.cameraFlySpeed, settings?.cameraFlyBoost]);
  const hostRef = useRef(null);
  const hintRef = useRef(null);
  const viewRef = useRef(null);
  useViewportScaleMarks(() => viewRef.current?.scene);
  const rigRef = useRef(null);
  const controlsRef = useRef(null);
  const lookRef = useRef(null);
  const skyRef = useRef(null);
  const placeSessionRef = useRef(null);
  const dragRef = useRef(null);
  const editBusyRef = useRef(false);
  const gridRef = useRef({ gridSize, gridSnap });
  const definitionRef = useRef(definition);
  const editCtxRef = useRef({});

  useEffect(() => {
    gridRef.current = { gridSize, gridSnap };
  }, [gridSize, gridSnap]);

  useEffect(() => {
    definitionRef.current = definition;
  }, [definition]);

  useEffect(() => {
    editCtxRef.current = {
      world,
      mode,
      selectedActorIds: selectedActorIds || [],
      gridSize,
      gridSnap,
      gizmoSpace,
      rotationSnapDegrees: settings?.rotationSnapDegrees ?? 5,
      scaleSnapIncrement: settings?.scaleSnapIncrement ?? 0.1,
      selectActor,
      duplicateSelected,
      previewActorPositions,
      previewActorLocalTransforms,
      commitTransforms,
      setStatus,
      cameraMode: multiVp.prefs?.panes?.find((p) => p.id === multiVp.prefs?.activePaneId)?.cameraMode
        || multiVp.prefs?.panes?.[0]?.cameraMode
        || 'perspective',
    };
  }, [
    world,
    mode,
    selectedActorIds,
    gridSize,
    gridSnap,
    gizmoSpace,
    settings?.rotationSnapDegrees,
    settings?.scaleSnapIncrement,
    selectActor,
    duplicateSelected,
    previewActorPositions,
    previewActorLocalTransforms,
    commitTransforms,
    setStatus,
    multiVp.prefs,
  ]);

  // First open: one perspective pane, and leftover ×100 framing back to meters.
  // The layout chips stay free to split the view after that.
  const skyScenePrefs = multiVp.prefs;
  const setSkyScenePrefs = multiVp.setPrefs;
  const skySceneOpenedRef = useRef(false);
  useEffect(() => {
    if (!skyScenePrefs) return;
    let next = skyScenePrefs;
    if (!skySceneOpenedRef.current) {
      skySceneOpenedRef.current = true;
      next = skyWorksPreviewOpenPrefs(next, { skyScene: true });
    }
    next = ensureSkySceneViewportFraming(next);
    if (next !== skyScenePrefs) setSkyScenePrefs(next);
  }, [skyScenePrefs, setSkyScenePrefs]);

  const onChangeSkyScenePrefs = (next) => {
    multiVp.onChangePrefs(ensureSkySceneViewportFraming(next));
  };

  const onResetSkySceneCamera = (paneId) => {
    multiVp.setPrefs((prev) => {
      if (!prev) return prev;
      const panes = (prev.panes || []).map((p) => {
        if (p.id !== paneId) return p;
        const home = skyScenePreviewHomePose(p.cameraMode);
        return {
          ...p,
          position: [...home.position],
          target: [...home.target],
          frustumSize: home.frustumSize,
        };
      });
      return { ...prev, panes, activePaneId: paneId || prev.activePaneId };
    });
  };

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return undefined;

    const canvas = document.createElement('canvas');
    canvas.className = 'bb-skybox-preview__canvas';
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.display = 'block';
    host.appendChild(canvas);

    let view = null;
    let controls = null;
    let rig = null;
    let look = null;
    let sky = null;
    let ro = null;
    let raf = 0;
    try {
      view = new SceneView({ canvas, editMode: true });
      viewRef.current = view;
      applySkyScenePreviewClipPlanes(view.camera);
      const mainResolver = runtimeRef.current?.sceneView?.assetResolver || null;
      if (mainResolver) view.setAssetResolver(mainResolver);

      look = createSkyScenePreviewLookHelpers();
      attachSkyScenePreviewLookHelpers(view.scene, look);
      lookRef.current = look;

      if (definitionRef.current) {
        sky = applySkyboxDefinition(view.renderer, view.scene, definitionRef.current);
        setPreviewSkyRotation(view.scene, definitionRef.current.rotation);
        skyRef.current = sky;
        view.setSkyCloudOverride?.(definitionRef.current);
        attachSkyScenePreviewClouds(view);
      }

      const home = skyScenePreviewHomePose('perspective');
      controls = new OrbitControls(view.camera, canvas);
      controls.enableDamping = true;
      controls.target.set(home.target[0], home.target[1], home.target[2]);
      view.camera.position.set(home.position[0], home.position[1], home.position[2]);
      controls.update();
      controlsRef.current = controls;

      rig = createPreviewCameraRig({
        canvas,
        renderer: view.renderer,
        controls,
        camera: view.camera,
        viewport: multiVpHost,
        // Same Perspective controls as the Level viewport.
        getClassicOrbitWanted: () => false,
        isBlocked: () => editBusyRef.current || Boolean(dragRef.current),
        getFlySpeed: () => flyRef.current.speed,
        getFlyBoost: () => flyRef.current.boost,
      });
      rigRef.current = rig;

      const resolvePick = (e, { activate = false } = {}) => {
        const r = rigRef.current;
        const v = viewRef.current;
        if (!r?.host || !v) return null;
        const { nx, ny, camera } = r.host.pointerNorm(e, v.canvas || canvas, { activate });
        return {
          nx,
          ny,
          camera: camera || r.camera || v.camera,
          sceneView: v,
        };
      };

      const onEditPointerDown = (e) => {
        if (e.button !== 0) return;
        // LMB+RMB elevate owns the pointer — skip pick / gizmo.
        if (e.buttons === 3) return;
        const ctx = editCtxRef.current;
        if (ctx.mode !== 'edit' || !ctx.world) return;
        const pick = resolvePick(e, { activate: true });
        if (!pick) return;

        if (beginSkySceneGizmoDrag(e, {
          world: ctx.world,
          sceneView: pick.sceneView,
          camera: pick.camera,
          nx: pick.nx,
          ny: pick.ny,
          selectedActorIds: ctx.selectedActorIds,
          cameraMode: ctx.cameraMode,
          duplicateSelected: ctx.duplicateSelected,
          setStatus: ctx.setStatus,
          dragRef,
          orbitControls: controlsRef.current,
        })) {
          editBusyRef.current = true;
          e.preventDefault();
          e.stopPropagation();
          return;
        }

        pickSkySceneActor(e, {
          sceneView: pick.sceneView,
          camera: pick.camera,
          nx: pick.nx,
          ny: pick.ny,
          selectActor: ctx.selectActor,
        });
      };

      const onEditPointerMove = (e) => {
        const drag = dragRef.current;
        if (!drag) return;
        const ctx = editCtxRef.current;
        const pick = resolvePick(e, { activate: false });
        if (!pick) return;
        moveSkySceneGizmoDrag(e, {
          world: ctx.world,
          sceneView: pick.sceneView,
          camera: pick.camera,
          nx: pick.nx,
          ny: pick.ny,
          drag,
          gridSize: ctx.gridSize,
          gridSnap: ctx.gridSnap,
          gizmoSpace: ctx.gizmoSpace,
          rotationSnapDegrees: ctx.rotationSnapDegrees,
          scaleSnapIncrement: ctx.scaleSnapIncrement,
          previewActorPositions: ctx.previewActorPositions,
          previewActorLocalTransforms: ctx.previewActorLocalTransforms,
          selectedActorIds: ctx.selectedActorIds,
        });
      };

      const onEditPointerUp = (e) => {
        const drag = dragRef.current;
        if (!drag) return;
        const ctx = editCtxRef.current;
        dragRef.current = null;
        editBusyRef.current = false;
        endSkySceneGizmoDrag({
          world: ctx.world,
          sceneView: viewRef.current,
          drag,
          commitTransforms: ctx.commitTransforms,
          orbitControls: controlsRef.current,
          mode: ctx.mode,
        });
        try {
          e.currentTarget?.releasePointerCapture?.(e.pointerId);
        } catch {
          /* ignore */
        }
      };

      // Capture so gizmo / pick run before the Level-like camera dual-elevate path.
      canvas.addEventListener('pointerdown', onEditPointerDown, true);
      canvas.addEventListener('pointermove', onEditPointerMove, true);
      canvas.addEventListener('pointerup', onEditPointerUp, true);
      canvas.addEventListener('pointercancel', onEditPointerUp, true);
      canvas._bbSkyEdit = {
        onEditPointerDown,
        onEditPointerMove,
        onEditPointerUp,
      };

      const resize = () => {
        const w = Math.max(1, host.clientWidth);
        const h = Math.max(1, host.clientHeight);
        view.setSize(w, h);
        rig.resize(w, h);
      };
      resize();
      ro = new ResizeObserver(resize);
      ro.observe(host);

      let lastTick = performance.now();
      const tick = () => {
        raf = requestAnimationFrame(tick);
        const now = performance.now();
        const dt = Math.min(0.05, (now - lastTick) / 1000);
        lastTick = now;
        applySkyScenePreviewClipPlanes(view.camera);
        applySkyScenePreviewClipPlanes(rig.camera);
        for (const id of ['pane-0', 'pane-1', 'pane-2', 'pane-3']) {
          applySkyScenePreviewClipPlanes(rig.host?.getCamera?.(id));
        }
        // Real dt — update(0) froze WASD, so Perspective did not fly like Level.
        rig.update(dt);
        applySkyScenePreviewClipPlanes(rig.camera);
        const clouds = view.skyCloudSphere;
        clouds?.tick?.(dt);
        clouds?.setPerspectiveVisible?.(!rig.camera?.isOrthographicCamera);
        rig.render(view.scene);
      };
      tick();
      if (hintRef.current) {
        hintRef.current.textContent = 'Sky scene — W/E/R move·rotate·scale · drag meshes from Asset Viewer';
      }

      setSkyScenePreviewBridge({
        hasView: () => Boolean(viewRef.current),
        clearGhost: () => {
          clearSkyScenePlacementGhost(viewRef.current);
          placeSessionRef.current = null;
        },
        resolvePoseFromEvent: (event) => {
          const v = viewRef.current;
          const r = rigRef.current;
          const canvasEl = v?.canvas || canvas;
          if (!v || !r?.host) {
            return { valid: true, position: { x: 0, y: 50, z: 0 }, rotation: { x: 0, y: 0, z: 0 } };
          }
          const { nx, ny, camera } = r.host.pointerNorm(event, canvasEl, { activate: true });
          const { gridSize: g, gridSnap: snap } = gridRef.current;
          return resolveSkySceneSurfacePose(
            v,
            nx,
            ny,
            camera || r.camera || v.camera,
            { placement: 'upright' },
            { gridSize: g, gridSnap: snap },
          );
        },
      });
    } catch {
      viewRef.current = null;
      rigRef.current = null;
      controlsRef.current = null;
      lookRef.current = null;
      skyRef.current = null;
      setSkyScenePreviewBridge(null);
      if (canvas.parentNode === host) host.removeChild(canvas);
      if (hintRef.current) {
        hintRef.current.textContent = 'Sky scene preview needs WebGL. Placed actors still appear in the Level Viewport / Outliner.';
      }
    }

    return () => {
      cancelAnimationFrame(raf);
      ro?.disconnect?.();
      const handlers = canvas._bbSkyEdit;
      if (handlers) {
        canvas.removeEventListener('pointerdown', handlers.onEditPointerDown, true);
        canvas.removeEventListener('pointermove', handlers.onEditPointerMove, true);
        canvas.removeEventListener('pointerup', handlers.onEditPointerUp, true);
        canvas.removeEventListener('pointercancel', handlers.onEditPointerUp, true);
        delete canvas._bbSkyEdit;
      }
      setSkyScenePreviewBridge(null);
      clearSkyScenePlacementGhost(view);
      placeSessionRef.current = null;
      dragRef.current = null;
      editBusyRef.current = false;
      sky?.dispose?.();
      skyRef.current = null;
      look?.dispose?.();
      lookRef.current = null;
      rig?.dispose?.();
      controls?.dispose?.();
      controlsRef.current = null;
      view?.dispose?.();
      viewRef.current = null;
      rigRef.current = null;
      if (canvas.parentNode === host) host.removeChild(canvas);
    };
  }, [runtimeRef, multiVpHost]);

  useEffect(() => {
    const view = viewRef.current;
    // The open level is still in context for a frame while a sky scene file loads.
    if (!view || !world || (!mapReady && editor.levelSession?.kind !== 'skyScene')) return;
    const mainResolver = runtimeRef.current?.sceneView?.assetResolver || null;
    if (mainResolver && view.assetResolver !== mainResolver) {
      view.setAssetResolver(mainResolver);
    }
    view.syncFromWorld(world);
    view.setSelection(selectedActorIds || [], world);
    syncSkyScenePreviewGizmo(view, {
      transformMode,
      gizmoSpace,
      pivotEditMode,
      scaleHandleStyle,
    });
    // World sync replaces authored background/env — re-apply draft look + helpers.
    const look = lookRef.current;
    if (look) attachSkyScenePreviewLookHelpers(view.scene, look);
    const def = definitionRef.current;
    if (def) {
      let sky = skyRef.current;
      if (!sky) {
        sky = applySkyboxDefinition(view.renderer, view.scene, def);
        skyRef.current = sky;
      } else {
        sky.update(def);
      }
      setPreviewSkyRotation(view.scene, def.rotation);
      view.setSkyCloudOverride?.(def);
      attachSkyScenePreviewClouds(view);
    }
  }, [
    world,
    revision,
    mapReady,
    editor.levelSession,
    selectedActorIds,
    runtimeRef,
    transformMode,
    gizmoSpace,
    pivotEditMode,
    scaleHandleStyle,
  ]);

  useEffect(() => {
    syncSkyScenePreviewGizmo(viewRef.current, {
      transformMode,
      gizmoSpace,
      pivotEditMode,
      scaleHandleStyle,
    });
  }, [transformMode, gizmoSpace, pivotEditMode, scaleHandleStyle]);

  useEffect(() => {
    const view = viewRef.current;
    if (!view || !definition) return;
    let sky = skyRef.current;
    if (!sky) {
      sky = applySkyboxDefinition(view.renderer, view.scene, definition);
      skyRef.current = sky;
    } else {
      sky.update(definition);
    }
    setPreviewSkyRotation(view.scene, definition.rotation);
    view.setSkyCloudOverride?.(definition);
    attachSkyScenePreviewClouds(view);
  }, [definition]);

  const onDragOver = (e) => {
    if (mode === 'play') return;
    const types = [...(e.dataTransfer?.types || [])];
    // Sky look drops (skybox / sky texture) bubble to the stage handler.
    if (types.includes(ASSET_DRAG_MIME_SKYBOX) || types.includes(ASSET_DRAG_MIME_TEXTURE)) return;
    if (!dataTransferHasSkyScenePlaceable(e.dataTransfer)) return;
    e.preventDefault();
    e.stopPropagation();
    e.dataTransfer.dropEffect = 'copy';

    const view = viewRef.current;
    const rig = rigRef.current;
    if (!view || !rig?.host) return;

    const { nx, ny, camera } = rig.host.pointerNorm(e, view.canvas, { activate: true });
    const payload = placeSessionRef.current?.payload || {
      placement: 'upright',
      action: 'asset',
    };
    const { gridSize: g, gridSnap: snap } = gridRef.current;
    const pose = resolveSkySceneSurfacePose(
      view,
      nx,
      ny,
      camera || rig.camera || view.camera,
      payload,
      {
        gridSize: g,
        gridSnap: snap,
        candidateIndex: placeSessionRef.current?.candidateIndex || 0,
      },
    );
    placeSessionRef.current = {
      ...(placeSessionRef.current || {}),
      payload,
      pose,
      dragging: true,
    };
    updateSkyScenePlacementGhost(view, pose, payload, g, snap);
  };

  const onDragLeave = (e) => {
    if (e.currentTarget.contains(e.relatedTarget)) return;
    clearSkyScenePlacementGhost(viewRef.current);
    placeSessionRef.current = null;
  };

  const onDrop = (e) => {
    if (mode === 'play') return;
    const types = [...(e.dataTransfer?.types || [])];
    if (types.includes(ASSET_DRAG_MIME_SKYBOX) || types.includes(ASSET_DRAG_MIME_TEXTURE)) return;
    if (!dataTransferHasSkyScenePlaceable(e.dataTransfer)) return;

    const placeable = skyScenePlaceableFromDataTransfer(e.dataTransfer, registry);
    clearSkyScenePlacementGhost(viewRef.current);
    placeSessionRef.current = null;
    // Non-mesh/prefab ASSET_DRAG_MIME (e.g. material) — leave for the stage / ignore.
    if (!placeable) return;
    e.preventDefault();
    e.stopPropagation();
    if (placeable.error) {
      setStatus?.(placeable.error);
      return;
    }

    const view = viewRef.current;
    const rig = rigRef.current;
    let pose = { valid: true, position: { x: 0, y: 50, z: 0 }, rotation: { x: 0, y: 0, z: 0 } };
    if (view && rig?.host) {
      const { nx, ny, camera } = rig.host.pointerNorm(e, view.canvas, { activate: true });
      const { gridSize: g, gridSnap: snap } = gridRef.current;
      pose = resolveSkySceneSurfacePose(
        view,
        nx,
        ny,
        camera || rig.camera || view.camera,
        placeable.payload,
        { gridSize: g, gridSnap: snap },
      );
    }
    if (!pose?.valid || !pose.position) {
      setStatus?.('Could not find a place surface under the cursor.');
      return;
    }

    const placeWorld = world || runtimeRef.current?.world || null;
    const poseOpts = {
      ...(placeWorld ? { world: placeWorld } : {}),
      gridSnap,
      gridSize,
      snapY: false,
      rotation: pose.rotation,
    };
    void (async () => {
      let placed = null;
      if (placeable.assetKind === 'prefab') {
        placed = await placePrefabAsset(placeable.entry, pose.position, poseOpts);
      } else if (placeable.assetKind === 'particle' && placeParticleAsset) {
        placed = placeParticleAsset(placeable.entry, pose.position, poseOpts);
      } else {
        placed = placeMeshAsset(placeable.entry, pose.position, poseOpts);
      }
      if (placed) {
        runtimeRef.current?.resyncWorld?.();
        viewRef.current?.syncFromWorld?.(placeWorld || world);
        setStatus?.(`Placed “${placeable.label}” in the sky scene.`);
      }
    })();
  };

  return (
    <div
      className="bb-skybox-preview bb-skybox-preview--sky-scene"
      aria-label="Sky scene preview"
      ref={multiVp.enabled ? multiVp.shellRef : undefined}
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
    >
      {multiVp.enabled && multiVp.prefs ? (
        <ViewportLayout
          prefs={multiVp.prefs}
          shellWidth={multiVp.shellWidth}
          shellHeight={multiVp.shellHeight}
          layoutOnly
          onChangePrefs={onChangeSkyScenePrefs}
          onActivatePane={multiVp.onActivatePane}
          onResetCamera={onResetSkySceneCamera}
        />
      ) : null}
      <div ref={hostRef} className="bb-skybox-preview__host" />
      <p ref={hintRef} className="bb-skybox-preview__sky-scene-hint bb-muted">
        Sky scene — W/E/R move·rotate·scale · drag meshes from Asset Viewer
      </p>
    </div>
  );
}

/** The sky-scene preview draws its own scene, so the cloud sphere has to live in that scene. */
function attachSkyScenePreviewClouds(view) {
  const clouds = view?.skyCloudSphere;
  if (!clouds?.mesh || !view?.scene) return;
  clouds.mesh.scale.setScalar(SKY_SCENE_PREVIEW_CLOUD_SCALE);
  if (clouds.mesh.parent !== view.scene) view.scene.add(clouds.mesh);
}
