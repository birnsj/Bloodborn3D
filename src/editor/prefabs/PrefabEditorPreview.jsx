import { useEffect, useRef, useState } from 'react';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { SceneView } from '../../runtime/SceneView.js';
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
  resolveSkySceneSurfacePose,
  updateSkyScenePlacementGhost,
} from '../skybox/skyScenePreviewPlacement.js';
import {
  ensureSkySceneViewportFraming,
  skyScenePreviewHomePose,
} from '../skybox/skyScenePreviewLookHelpers.js';
import { skyWorksPreviewOpenPrefs } from '../skybox/skyWorksPreviewViewport.js';
import {
  beginSkySceneGizmoDrag,
  endSkySceneGizmoDrag,
  moveSkySceneGizmoDrag,
  pickSkySceneActor,
  syncSkyScenePreviewGizmo,
} from '../skybox/skyScenePreviewEdit.js';
import { resolvePrefabInstance } from '../../prefabs/prefabInstance.js';
import { wouldCreatePrefabCycle } from '../../prefabs/prefabOps.js';
import {
  dataTransferHasPrefabEditorDrop,
  prefabEditorDropFromDataTransfer,
} from './prefabEditorDrop.js';

async function loadPrefabDefinitionChain(getPrefabDefinition, startId) {
  const defs = {};
  const stack = [startId];
  while (stack.length) {
    const id = stack.pop();
    if (!id || Object.prototype.hasOwnProperty.call(defs, id)) continue;
    const raw = getPrefabDefinition ? await getPrefabDefinition(id) : null;
    defs[id] = raw || null;
    if (!raw) continue;
    for (const nestedId of raw.nestedPrefabIds || []) stack.push(nestedId);
    for (const actor of raw.actors || []) {
      if (actor?.prefab?.prefabId) stack.push(actor.prefab.prefabId);
    }
  }
  return defs;
}

/**
 * Prefab Editor owned-map preview. Same meter SceneView, multi-pane layout,
 * Level-like camera, gizmo, and Asset Viewer drops as the Sky Works sky scene.
 */
export function PrefabEditorPreview({
  session,
  world,
  revision,
  selectedActorIds,
  assetResolver,
  prefabId = null,
}) {
  const editor = useEditor();
  const {
    gridSize,
    gridSnap,
    mode,
    transformMode,
    gizmoSpace,
    pivotEditMode,
    scaleHandleStyle,
  } = editor;
  const { settings } = useEditorSettings();
  const { registry, getPrefabDefinition, setStatus } = useAssetBrowser();
  const multiVp = usePreviewMultiViewport(PREVIEW_VIEWPORT_STORAGE.prefab);
  const multiVpHost = multiVp.hostAccess;
  const [dropHover, setDropHover] = useState(false);
  const flyRef = useRef({ speed: 4.5, boost: 2.75 });
  useEffect(() => {
    flyRef.current = {
      speed: (Number(settings?.cameraFlySpeed) || 450) * 0.01,
      boost: Number(settings?.cameraFlyBoost) || 2.75,
    };
  }, [settings?.cameraFlySpeed, settings?.cameraFlyBoost]);

  const hostRef = useRef(null);
  const viewRef = useRef(null);
  useViewportScaleMarks(() => viewRef.current?.scene);
  const rigRef = useRef(null);
  const controlsRef = useRef(null);
  const placeSessionRef = useRef(null);
  const dragRef = useRef(null);
  const editBusyRef = useRef(false);
  const gridRef = useRef({ gridSize, gridSnap });
  const editCtxRef = useRef({});

  useEffect(() => {
    gridRef.current = { gridSize, gridSnap };
  }, [gridSize, gridSnap]);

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
      selectActor: (id, opts) => session?.selectActor?.(id, opts),
      duplicateSelected: (opts) => session?.duplicateSelected?.(opts) || [],
      previewActorPositions: (updates) => session?.previewActorPositions?.(updates),
      previewActorLocalTransforms: (updates) => session?.previewActorLocalTransforms?.(updates),
      commitTransforms: (changes, label) => session?.commitTransforms?.(changes, label),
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
    session,
    setStatus,
    multiVp.prefs,
  ]);

  const prefs = multiVp.prefs;
  const setPrefs = multiVp.setPrefs;
  const openedRef = useRef(false);
  useEffect(() => {
    if (!prefs) return;
    let next = prefs;
    if (!openedRef.current) {
      openedRef.current = true;
      next = skyWorksPreviewOpenPrefs(next, { skyScene: true });
    }
    next = ensureSkySceneViewportFraming(next);
    if (next !== prefs) setPrefs(next);
  }, [prefs, setPrefs]);

  const onChangePrefs = (next) => {
    multiVp.onChangePrefs(ensureSkySceneViewportFraming(next));
  };

  const onResetCamera = (paneId) => {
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
    canvas.className = 'bb-prefab-editor__canvas';
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.display = 'block';
    host.appendChild(canvas);

    let view = null;
    let controls = null;
    let rig = null;
    let ro = null;
    let raf = 0;
    try {
      view = new SceneView({ canvas, editMode: true });
      viewRef.current = view;
      if (assetResolver) view.setAssetResolver(assetResolver);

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

      canvas.addEventListener('pointerdown', onEditPointerDown, true);
      canvas.addEventListener('pointermove', onEditPointerMove, true);
      canvas.addEventListener('pointerup', onEditPointerUp, true);
      canvas.addEventListener('pointercancel', onEditPointerUp, true);
      canvas._bbPrefabEdit = {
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
        rig.update(dt);
        rig.render(view.scene);
      };
      tick();
    } catch {
      viewRef.current = null;
      rigRef.current = null;
      controlsRef.current = null;
      if (canvas.parentNode === host) host.removeChild(canvas);
    }

    return () => {
      cancelAnimationFrame(raf);
      ro?.disconnect?.();
      const handlers = canvas._bbPrefabEdit;
      if (handlers) {
        canvas.removeEventListener('pointerdown', handlers.onEditPointerDown, true);
        canvas.removeEventListener('pointermove', handlers.onEditPointerMove, true);
        canvas.removeEventListener('pointerup', handlers.onEditPointerUp, true);
        canvas.removeEventListener('pointercancel', handlers.onEditPointerUp, true);
        delete canvas._bbPrefabEdit;
      }
      clearSkyScenePlacementGhost(view);
      placeSessionRef.current = null;
      dragRef.current = null;
      editBusyRef.current = false;
      rig?.dispose?.();
      controls?.dispose?.();
      controlsRef.current = null;
      view?.dispose?.();
      viewRef.current = null;
      rigRef.current = null;
      if (canvas.parentNode === host) host.removeChild(canvas);
    };
  }, [assetResolver, multiVpHost]);

  useEffect(() => {
    const view = viewRef.current;
    if (!view || !world) return;
    if (assetResolver && view.assetResolver !== assetResolver) {
      view.setAssetResolver(assetResolver);
    }
    view.syncFromWorld(world);
    view.setSelection?.(selectedActorIds || [], world);
    syncSkyScenePreviewGizmo(view, {
      transformMode,
      gizmoSpace,
      pivotEditMode,
      scaleHandleStyle,
    });
  }, [
    world,
    revision,
    selectedActorIds,
    assetResolver,
    transformMode,
    gizmoSpace,
    pivotEditMode,
    scaleHandleStyle,
  ]);

  const onDragOver = (e) => {
    if (mode === 'play') return;
    if (!dataTransferHasPrefabEditorDrop(e.dataTransfer)) return;
    e.preventDefault();
    e.stopPropagation();
    e.dataTransfer.dropEffect = 'copy';
    if (!dropHover) setDropHover(true);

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
    setDropHover(false);
    clearSkyScenePlacementGhost(viewRef.current);
    placeSessionRef.current = null;
  };

  const onDrop = (e) => {
    if (mode === 'play') return;
    if (!dataTransferHasPrefabEditorDrop(e.dataTransfer)) return;
    const drop = prefabEditorDropFromDataTransfer(e.dataTransfer, registry);
    setDropHover(false);
    clearSkyScenePlacementGhost(viewRef.current);
    placeSessionRef.current = null;
    if (!drop) return;
    e.preventDefault();
    e.stopPropagation();
    if (drop.error) {
      setStatus?.(drop.error);
      return;
    }
    if (!session) return;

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
        { placement: 'upright' },
        { gridSize: g, gridSnap: snap },
      );
    }
    if (!pose?.valid || !pose.position) {
      setStatus?.('Could not find a place surface under the cursor.');
      return;
    }

    const poseOpts = {
      gridSnap,
      gridSize,
      snapY: false,
      rotation: pose.rotation,
    };
    void (async () => {
      let placed = null;
      if (drop.assetKind === 'prefab') {
        if (prefabId) {
          const defs = await loadPrefabDefinitionChain(getPrefabDefinition, drop.assetId);
          if (wouldCreatePrefabCycle(prefabId, [drop.assetId], (id) => defs[id])) {
            setStatus?.('That prefab cannot nest inside itself.');
            return;
          }
        }
        const raw = await getPrefabDefinition?.(drop.assetId);
        let definition = raw;
        if (raw?.parentId) {
          const parent = await getPrefabDefinition?.(raw.parentId);
          definition = resolvePrefabInstance(raw, parent).definition || raw;
        }
        placed = await session.placePrefabAsset(definition, pose.position, poseOpts);
      } else if (drop.assetKind === 'particle') {
        placed = session.placeParticleAsset(drop.entry, pose.position, poseOpts);
      } else {
        placed = session.placeMeshAsset(drop.entry, pose.position, poseOpts);
      }
      if (placed) {
        viewRef.current?.syncFromWorld?.(session.world || world);
        setStatus?.(`Placed “${drop.label}” on the Prefab.`);
      }
    })().catch((err) => setStatus?.(err.message || 'Could not place on the Prefab.'));
  };

  return (
    <div
      className={`bb-prefab-editor__viewport${dropHover ? ' is-drop-target' : ''}`}
      aria-label="Prefab preview"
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
          onChangePrefs={onChangePrefs}
          onActivatePane={multiVp.onActivatePane}
          onResetCamera={onResetCamera}
        />
      ) : null}
      <div ref={hostRef} className="bb-prefab-editor__host" />
      <p className="bb-prefab-editor__hint bb-muted">
        Prefab — W/E/R move·rotate·scale · drag meshes from Asset Viewer
      </p>
    </div>
  );
}
