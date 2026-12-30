import { useEffect, useRef, useState } from 'react';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { SceneView } from '../../runtime/SceneView.js';
import { createPreviewCameraRig } from '../preview/previewCameraRig.js';
import { usePreviewMultiViewport } from '../preview/usePreviewMultiViewport.js';
import { ViewportLayout } from '../viewport/ViewportLayout.jsx';
import { useViewportScaleMarks } from '../viewport/useViewportScaleMarks.js';
import { useEditor } from '../EditorContext.jsx';
import { useEditorSettings } from '../EditorSettingsContext.jsx';
import { useAssetBrowser } from '../assets/AssetBrowserContext.jsx';
import {
  OWNED_MAP_FALLBACK_POSE,
  clearOwnedMapPlacementGhost,
  dataTransferHasOwnedMapDrop,
  ownedMapDropFromDataTransfer,
  placeOwnedMapDrop,
  resolveOwnedMapSurfacePose,
  updateOwnedMapPlacementGhost,
} from './ownedMapPlacement.js';
import { ensureOwnedMapFraming, ownedMapHomePose, ownedMapOpenPrefs } from './ownedMapViewPrefs.js';
import {
  beginOwnedMapGizmoDrag,
  endOwnedMapGizmoDrag,
  focusOwnedMapCamera,
  frameOwnedMapActors,
  moveOwnedMapGizmoDrag,
  pickOwnedMapActor,
  syncOwnedMapGizmo,
} from './ownedMapEdit.js';
import { registerOwnedMapFocus } from './ownedMapKeyboardScope.js';
import { captureActivePreviewPanePose } from '../preview/previewMultiViewport.js';

/**
 * Scene editing view for an owned map (Prefab Editor, Sky Works): canvas, Level-like camera,
 * pane layout, picking, gizmo moves and Asset Viewer drops.
 *
 * An editor adds its own behavior through props:
 * - `createSceneAddon(view)` returns optional hooks drawn into this SceneView
 *   (beforeCamera, afterCamera, afterSync, setState, dispose). Keep the factory stable.
 * - `acceptsDrag` decides which drags this view takes; the rest bubble to the parent.
 * - `checkPrefab` may refuse a prefab drop with a message.
 * - `apiRef` receives `{ resolvePoseFromEvent }` for drops that arrive as the view mounts.
 * - `frameActorsKey` frames the camera on the map's actors once per key (Prefab Editor).
 */
export function OwnedMapViewport({
  session,
  world,
  revision,
  selectedActorIds,
  storageKey,
  label,
  targetLabel = 'map',
  dropOptions,
  acceptsDrag = dataTransferHasOwnedMapDrop,
  checkPrefab,
  createSceneAddon,
  sceneAddonState,
  apiRef,
  className = '',
  frameActorsKey = null,
}) {
  const {
    gridSize,
    gridSnap,
    mode,
    transformMode,
    gizmoSpace,
    pivotEditMode,
  } = useEditor();
  const { settings } = useEditorSettings();
  const { registry, getPrefabDefinition, setStatus, assetResolver } = useAssetBrowser();
  const multiVp = usePreviewMultiViewport(storageKey);
  const multiVpHost = multiVp.hostAccess;
  const [dropHover, setDropHover] = useState(false);
  const flyRef = useRef({ speed: 4.5, boost: 2.75 });
  useEffect(() => {
    flyRef.current = {
      // Level free-fly: cameraFlySpeed is stored as 450 → 4.5 scene units/sec (* 0.01).
      speed: (Number(settings?.cameraFlySpeed) || 450) * 0.01,
      boost: Number(settings?.cameraFlyBoost) || 2.75,
    };
  }, [settings?.cameraFlySpeed, settings?.cameraFlyBoost]);

  const hostRef = useRef(null);
  const webglNoteRef = useRef(null);
  const viewRef = useRef(null);
  useViewportScaleMarks(() => viewRef.current?.scene);
  const rigRef = useRef(null);
  const controlsRef = useRef(null);
  const addonRef = useRef(null);
  const dragRef = useRef(null);
  const gridRef = useRef({ gridSize, gridSnap });
  const editCtxRef = useRef({});
  const latestRef = useRef({});
  const framedActorsKeyRef = useRef(null);

  useEffect(() => {
    gridRef.current = { gridSize, gridSnap };
  }, [gridSize, gridSnap]);

  useEffect(() => {
    latestRef.current = { assetResolver, sceneAddonState, frameActorsKey, multiVpHost };
  });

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
      commitTransforms: (changes, labelText) => session?.commitTransforms?.(changes, labelText),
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

  // First open: one perspective pane and meter framing. The layout chips stay free after that.
  const prefs = multiVp.prefs;
  const setPrefs = multiVp.setPrefs;
  const openedRef = useRef(false);
  useEffect(() => {
    if (!prefs) return;
    let next = prefs;
    if (!openedRef.current) {
      openedRef.current = true;
      next = ownedMapOpenPrefs(next);
    }
    next = ensureOwnedMapFraming(next);
    if (next !== prefs) setPrefs(next);
  }, [prefs, setPrefs]);

  const onChangePrefs = (next) => {
    multiVp.onChangePrefs(ensureOwnedMapFraming(next));
  };

  const onResetCamera = (paneId) => {
    if (frameActorsKey) {
      const view = viewRef.current;
      const controls = controlsRef.current;
      if (view && controls) {
        const camera = controls.object || rigRef.current?.camera || view.camera;
        if (frameOwnedMapActors(view, camera, controls)) {
          const live = multiVpHost?.getPrefs?.();
          if (live) multiVpHost.persistPrefs(captureActivePreviewPanePose(live, camera, controls.target));
          return;
        }
      }
    }
    multiVp.setPrefs((prev) => {
      if (!prev) return prev;
      const panes = (prev.panes || []).map((p) => {
        if (p.id !== paneId) return p;
        const home = ownedMapHomePose(p.cameraMode);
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
    if (!session) return undefined;
    return registerOwnedMapFocus(session, () => {
      const view = viewRef.current;
      const controls = controlsRef.current;
      if (!view || !controls) return;
      const camera = controls.object || rigRef.current?.camera || view.camera;
      if (!focusOwnedMapCamera(view, camera, controls, session.selectedActorIds)) return;
      const live = multiVpHost?.getPrefs?.();
      if (live) multiVpHost.persistPrefs(captureActivePreviewPanePose(live, camera, controls.target));
    });
  }, [session, multiVpHost]);

  useEffect(() => {
    if (!apiRef) return undefined;
    const api = {
      resolvePoseFromEvent: (event) => resolvePoseFromEvent(viewRef.current, rigRef.current, event, gridRef.current),
    };
    apiRef.current = api;
    return () => {
      if (apiRef.current === api) apiRef.current = null;
    };
  }, [apiRef]);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return undefined;

    const canvas = document.createElement('canvas');
    canvas.className = 'bb-owned-map-viewport__canvas';
    host.appendChild(canvas);

    let view = null;
    let controls = null;
    let rig = null;
    let addon = null;
    let ro = null;
    let raf = 0;
    let handlers = null;
    if (webglNoteRef.current) webglNoteRef.current.hidden = true;
    try {
      view = new SceneView({ canvas, editMode: true });
      viewRef.current = view;
      if (latestRef.current.assetResolver) view.setAssetResolver(latestRef.current.assetResolver);

      if (createSceneAddon) {
        addon = createSceneAddon(view);
        addonRef.current = addon;
        addon.setState?.(latestRef.current.sceneAddonState);
      }

      const home = ownedMapHomePose('perspective');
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
        isBlocked: () => Boolean(dragRef.current) || Boolean(addonRef.current?.isBlocking?.()),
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

      const onPointerDown = (e) => {
        // Keep keyboard focus in this editor so Delete and Undo reach it.
        canvas.focus?.({ preventScroll: true });
        if (e.button !== 0) return;
        // LMB+RMB elevate owns the pointer — skip pick / gizmo.
        if (e.buttons === 3) return;
        const ctx = editCtxRef.current;
        if (ctx.mode !== 'edit' || !ctx.world) return;
        const pick = resolvePick(e, { activate: true });
        if (!pick) return;
        const addonHit = addonRef.current?.onPointerDown?.(e, pick);
        if (addonHit === 'gizmo') return;
        if (addonHit) {
          e.preventDefault();
          e.stopPropagation();
          return;
        }

        if (beginOwnedMapGizmoDrag(e, {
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
          e.preventDefault();
          e.stopPropagation();
          return;
        }

        pickOwnedMapActor(e, {
          sceneView: pick.sceneView,
          camera: pick.camera,
          nx: pick.nx,
          ny: pick.ny,
          selectActor: ctx.selectActor,
        });
      };

      const onPointerMove = (e) => {
        const drag = dragRef.current;
        if (!drag) return;
        const ctx = editCtxRef.current;
        const pick = resolvePick(e, { activate: false });
        if (!pick) return;
        moveOwnedMapGizmoDrag(e, {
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

      const onPointerUp = (e) => {
        const drag = dragRef.current;
        if (!drag) return;
        const ctx = editCtxRef.current;
        dragRef.current = null;
        endOwnedMapGizmoDrag({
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
      handlers = { onPointerDown, onPointerMove, onPointerUp };
      canvas.addEventListener('pointerdown', onPointerDown, true);
      canvas.addEventListener('pointermove', onPointerMove, true);
      canvas.addEventListener('pointerup', onPointerUp, true);
      canvas.addEventListener('pointercancel', onPointerUp, true);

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
        addon?.beforeCamera?.(rig);
        rig.update(dt);
        addon?.afterCamera?.(rig, dt);
        const frameKey = latestRef.current.frameActorsKey;
        if (frameKey && framedActorsKeyRef.current !== frameKey) {
          const controlsNow = controlsRef.current;
          const cameraNow = controlsNow?.object || rigRef.current?.camera || view.camera;
          if (controlsNow && frameOwnedMapActors(view, cameraNow, controlsNow)) {
            framedActorsKeyRef.current = frameKey;
            const live = latestRef.current.multiVpHost?.getPrefs?.();
            if (live) {
              latestRef.current.multiVpHost.persistPrefs(
                captureActivePreviewPanePose(live, cameraNow, controlsNow.target),
              );
            }
          }
        }
        rig.render(view.scene);
      };
      tick();
    } catch {
      viewRef.current = null;
      rigRef.current = null;
      controlsRef.current = null;
      addonRef.current = null;
      if (webglNoteRef.current) webglNoteRef.current.hidden = false;
      if (canvas.parentNode === host) host.removeChild(canvas);
    }

    return () => {
      cancelAnimationFrame(raf);
      ro?.disconnect?.();
      if (handlers) {
        canvas.removeEventListener('pointerdown', handlers.onPointerDown, true);
        canvas.removeEventListener('pointermove', handlers.onPointerMove, true);
        canvas.removeEventListener('pointerup', handlers.onPointerUp, true);
        canvas.removeEventListener('pointercancel', handlers.onPointerUp, true);
      }
      clearOwnedMapPlacementGhost(view);
      dragRef.current = null;
      addon?.dispose?.();
      addonRef.current = null;
      rig?.dispose?.();
      controls?.dispose?.();
      controlsRef.current = null;
      view?.dispose?.();
      viewRef.current = null;
      rigRef.current = null;
      framedActorsKeyRef.current = null;
      if (canvas.parentNode === host) host.removeChild(canvas);
    };
  }, [multiVpHost, createSceneAddon]);

  useEffect(() => {
    const view = viewRef.current;
    if (!view || !world) return;
    if (assetResolver && view.assetResolver !== assetResolver) {
      view.setAssetResolver(assetResolver);
    }
    view.syncFromWorld(world);
    view.setSelection?.(selectedActorIds || [], world);
    syncOwnedMapGizmo(view, {
      transformMode,
      gizmoSpace,
      pivotEditMode,
    });
    addonRef.current?.afterSync?.();
    if (frameActorsKey && framedActorsKeyRef.current !== frameActorsKey) {
      const controls = controlsRef.current;
      const camera = controls?.object || rigRef.current?.camera || view.camera;
      if (controls && frameOwnedMapActors(view, camera, controls)) {
        framedActorsKeyRef.current = frameActorsKey;
        const live = multiVpHost?.getPrefs?.();
        if (live) multiVpHost.persistPrefs(captureActivePreviewPanePose(live, camera, controls.target));
      }
    }
  }, [
    world,
    revision,
    selectedActorIds,
    assetResolver,
    transformMode,
    gizmoSpace,
    pivotEditMode,
    multiVpHost,
    createSceneAddon,
    frameActorsKey,
  ]);

  useEffect(() => {
    addonRef.current?.setState?.(sceneAddonState);
  }, [sceneAddonState]);

  const onDragOver = (e) => {
    if (mode === 'play' || !acceptsDrag(e.dataTransfer)) return;
    e.preventDefault();
    e.stopPropagation();
    e.dataTransfer.dropEffect = 'copy';
    if (!dropHover) setDropHover(true);

    const view = viewRef.current;
    if (!view || !rigRef.current?.host) return;
    const pose = resolvePoseFromEvent(view, rigRef.current, e, gridRef.current);
    const { gridSize: g, gridSnap: snap } = gridRef.current;
    updateOwnedMapPlacementGhost(view, pose, { placement: 'upright', action: 'asset' }, g, snap);
  };

  const onDragLeave = (e) => {
    if (e.currentTarget.contains(e.relatedTarget)) return;
    setDropHover(false);
    clearOwnedMapPlacementGhost(viewRef.current);
  };

  const onDrop = (e) => {
    setDropHover(false);
    clearOwnedMapPlacementGhost(viewRef.current);
    if (mode === 'play' || !acceptsDrag(e.dataTransfer)) return;
    const drop = ownedMapDropFromDataTransfer(e.dataTransfer, registry, dropOptions || { targetLabel });
    if (!drop) return;
    e.preventDefault();
    e.stopPropagation();
    if (drop.error) {
      setStatus?.(drop.error);
      return;
    }
    if (!session) return;

    const pose = resolvePoseFromEvent(viewRef.current, rigRef.current, e, gridRef.current);
    if (!pose?.valid || !pose.position) {
      setStatus?.('Could not find a place surface under the cursor.');
      return;
    }
    void placeOwnedMapDrop({
      session,
      drop,
      pose,
      gridSize,
      gridSnap,
      getPrefabDefinition,
      checkPrefab,
    }).then(({ placed, refused }) => {
      if (refused) {
        setStatus?.(refused);
        return;
      }
      if (placed) setStatus?.(`Placed “${drop.label}” in the ${targetLabel}.`);
    }).catch((err) => setStatus?.(err.message || `Could not place in the ${targetLabel}.`));
  };

  return (
    <div
      className={`bb-owned-map-viewport${className ? ` ${className}` : ''}${dropHover ? ' is-drop-target' : ''}`}
      aria-label={`${label} preview`}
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
      <div ref={hostRef} className="bb-owned-map-viewport__host" />
      <p className="bb-owned-map-viewport__hint bb-muted">
        <span ref={webglNoteRef} hidden>This preview needs WebGL. </span>
        {`${label} — W/E/R move·rotate·scale · drag meshes from Asset Viewer`}
      </p>
    </div>
  );
}

function resolvePoseFromEvent(view, rig, event, { gridSize, gridSnap }) {
  if (!view || !rig?.host) {
    return {
      ...OWNED_MAP_FALLBACK_POSE,
      position: { ...OWNED_MAP_FALLBACK_POSE.position },
      rotation: { ...OWNED_MAP_FALLBACK_POSE.rotation },
    };
  }
  const { nx, ny, camera } = rig.host.pointerNorm(event, view.canvas, { activate: true });
  return resolveOwnedMapSurfacePose(
    view,
    nx,
    ny,
    camera || rig.camera || view.camera,
    { placement: 'upright' },
    { gridSize, gridSnap },
  );
}
