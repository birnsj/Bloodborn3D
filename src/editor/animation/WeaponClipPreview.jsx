import { useEffect, useRef } from 'react';

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { SceneView } from '../../runtime/SceneView.js';
import {
  createEquippedWeaponActorVisuals,
  syncWeaponSocketNodes,
  WEAPON_ANIM_ROOT_NAME,
} from '../../runtime/play/equippedWeaponVisuals.js';
import { animationDocToThreeClip, seekClipAction } from './clipThreeBridge.js';
import { applyLiveEditorOrbitDamping } from '../editorSettingsPrefs.js';
import { useEditor } from '../EditorContext.jsx';
import { useEditorSettings } from '../EditorSettingsContext.jsx';
import {
  applyWeaponPartGizmoSample,
  captureWeaponPartPose,
  pickWeaponPartId,
  placeWeaponPartGizmo,
} from './weaponClipPreviewGizmo.js';

function addLookOnlySocketHelpers(actorsRoot, sockets) {
  const helpers = [];
  for (const socket of sockets || []) {
    const node = actorsRoot.getObjectByName(socket.id);
    if (!node) continue;
    const axes = new THREE.AxesHelper(0.03);
    node.add(axes);
    helpers.push(axes);
  }
  return helpers;
}

function frameWeapon(camera, controls, root) {
  const box = new THREE.Box3().setFromObject(root);
  if (box.isEmpty()) {
    camera.position.set(0.22, 0.14, 0.28);
    controls.target.set(0, 0, 0);
    controls.update();
    return;
  }
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());
  const radius = Math.max(size.x, size.y, size.z, 0.08);
  camera.position.set(center.x + radius * 1.6, center.y + radius * 0.9, center.z + radius * 1.8);
  controls.target.copy(center);
  controls.update();
}

function pointerNorm(event, canvas) {
  const rect = canvas.getBoundingClientRect();
  return {
    nx: ((event.clientX - rect.left) / Math.max(rect.width, 1)) * 2 - 1,
    ny: -((event.clientY - rect.top) / Math.max(rect.height, 1)) * 2 + 1,
  };
}

/**
 * Motion Shop gun preview. Plays the selected clip on the same node names Play uses.
 * Part selection and the transform gizmo pose preview nodes only.
 */
export function WeaponClipPreview({
  definition,
  clipDoc = null,
  assetResolver = null,
  playing = true,
  loop = true,
  seek = null,
  onPlaybackTime = null,
  selectedPartId = null,
  onSelectPart = null,
  onPausePlayback = null,
  onPoseApi = null,
}) {
  const hostRef = useRef(null);
  const latestRef = useRef({});
  const { transformMode, setTransformMode, gizmoSpace, gridSize, gridSnap } = useEditor();
  const { settings } = useEditorSettings();

  useEffect(() => {
    latestRef.current = {
      ...latestRef.current,
      definition,
      clipDoc,
      assetResolver,
      playing,
      loop,
      seek,
      onPlaybackTime,
      selectedPartId,
      onSelectPart,
      onPausePlayback,
      transformMode,
      gizmoSpace,
      gridSize,
      gridSnap,
      rotationSnapDegrees: settings?.rotationSnapDegrees ?? 5,
      scaleSnapIncrement: settings?.scaleSnapIncrement ?? 0.1,
      onTransformMode: setTransformMode,
    };
  });

  useEffect(() => {
    const host = hostRef.current;
    if (!host || !definition) return undefined;
    const canvas = document.createElement('canvas');
    canvas.className = 'bb-weapon-clip-preview__canvas';
    canvas.tabIndex = 0;
    host.appendChild(canvas);

    let view = null;
    let controls = null;
    let mixer = null;
    let action = null;
    let raf = 0;
    let ro = null;
    let visuals = null;
    let last = performance.now();
    let disposed = false;
    let root = null;
    let handlers = null;
    const dragRef = { current: null };

    const actorIds = (definition.actors || []).map((actor) => actor.id).filter(Boolean);

    const selectedNode = () => {
      const id = latestRef.current.selectedPartId;
      if (!root || !id) return null;
      return root.getObjectByName(id);
    };

    const bindClip = (doc) => {
      const keepTime = Number.isFinite(action?.time)
        ? action.time
        : latestRef.current.pendingSeek;
      mixer?.stopAllAction?.();
      mixer = null;
      action = null;
      const clip = animationDocToThreeClip(doc);
      if (!clip || !root) return;
      mixer = new THREE.AnimationMixer(root);
      action = mixer.clipAction(clip);
      action.setLoop(latestRef.current.loop ? THREE.LoopRepeat : THREE.LoopOnce, Infinity);
      action.clampWhenFinished = !latestRef.current.loop;
      action.play();
      action.paused = !latestRef.current.playing;
      if (Number.isFinite(keepTime)) {
        seekClipAction(mixer, action, keepTime);
      }
    };

    try {
      view = new SceneView({ canvas, editMode: true });
      view.setGridVisible(false);
      if (assetResolver) view.setAssetResolver(assetResolver);
      const camera = view.camera;
      camera.near = 0.01;
      camera.far = 20;
      camera.updateProjectionMatrix();
      controls = new OrbitControls(camera, canvas);

      root = new THREE.Group();
      root.name = 'weapon-preview-root';
      const animRoot = new THREE.Group();
      animRoot.name = WEAPON_ANIM_ROOT_NAME;
      root.add(animRoot);
      view.scene.add(root);
      visuals = createEquippedWeaponActorVisuals({ firstPersonLayer: false });
      animRoot.add(visuals.root);

      const resize = () => {
        const w = Math.max(1, host.clientWidth);
        const h = Math.max(1, host.clientHeight);
        view.setSize(w, h);
      };
      resize();
      ro = new ResizeObserver(resize);
      ro.observe(host);

      const onPointerDown = (event) => {
        canvas.focus?.({ preventScroll: true });
        if (event.button !== 0) return;
        const current = latestRef.current;
        const { nx, ny } = pointerNorm(event, canvas);
        placeWeaponPartGizmo(view, selectedNode(), current);
        view.gizmo?.updateScreenScale?.(camera);
        const gizmoHit = view.pickGizmo?.(nx, ny, camera);
        if (gizmoHit && (gizmoHit.kind === 'move' || gizmoHit.kind === 'rotate' || gizmoHit.kind === 'scale')) {
          const node = selectedNode();
          if (!node) return;
          current.onPausePlayback?.();
          const raycaster = view.getRaycaster(nx, ny, camera);
          view.gizmo.beginDrag(gizmoHit, raycaster.ray);
          dragRef.current = {
            type: gizmoHit.kind,
            axis: gizmoHit.axis,
            startPose: captureWeaponPartPose(node),
          };
          if (controls) controls.enabled = false;
          try { canvas.setPointerCapture?.(event.pointerId); } catch { /* ignore */ }
          event.preventDefault();
          event.stopPropagation();
          return;
        }
        const raycaster = view.getRaycaster(nx, ny, camera);
        const picked = pickWeaponPartId(visuals.root, raycaster, actorIds);
        if (picked) {
          current.onSelectPart?.(picked);
          event.preventDefault();
        }
      };

      const onPointerMove = (event) => {
        const drag = dragRef.current;
        if (!drag) return;
        const current = latestRef.current;
        const node = selectedNode();
        if (!node) return;
        const { nx, ny } = pointerNorm(event, canvas);
        const raycaster = view.getRaycaster(nx, ny, camera);
        const sample = view.gizmo?.sampleDrag?.(raycaster.ray);
        if (!sample) return;
        applyWeaponPartGizmoSample(node, drag.startPose, drag, sample, {
          gizmoSpace: current.gizmoSpace,
          gridSnap: current.gridSnap,
          gridSize: current.gridSize,
          rotationSnapDegrees: current.rotationSnapDegrees,
          scaleSnapIncrement: current.scaleSnapIncrement,
          altKey: event.altKey,
        });
        placeWeaponPartGizmo(view, node, current);
      };

      const onPointerUp = (event) => {
        if (!dragRef.current) return;
        dragRef.current = null;
        view.gizmo?.endDrag?.();
        if (controls) controls.enabled = true;
        try { canvas.releasePointerCapture?.(event.pointerId); } catch { /* ignore */ }
      };

      const onKeyDown = (event) => {
        const key = String(event.key || '').toLowerCase();
        if (key === 'w') latestRef.current.onTransformMode?.('move');
        if (key === 'e') latestRef.current.onTransformMode?.('rotate');
        if (key === 'r') latestRef.current.onTransformMode?.('scale');
      };

      handlers = { onPointerDown, onPointerMove, onPointerUp, onKeyDown };
      canvas.addEventListener('pointerdown', onPointerDown, true);
      canvas.addEventListener('pointermove', onPointerMove, true);
      canvas.addEventListener('pointerup', onPointerUp, true);
      canvas.addEventListener('pointercancel', onPointerUp, true);
      canvas.addEventListener('keydown', onKeyDown);

      void visuals.sync({
        definition,
        assetResolver,
        isCurrent: () => !disposed,
      }).then(() => {
        if (disposed) return;
        syncWeaponSocketNodes(visuals.root, definition.sockets);
        addLookOnlySocketHelpers(visuals.root, definition.sockets);
        frameWeapon(camera, controls, root);
        bindClip(latestRef.current.clipDoc);
        latestRef.current.bindClip = bindClip;
        latestRef.current.captureSelectedPose = () => captureWeaponPartPose(selectedNode());
      }).catch(() => {});

      const tick = () => {
        raf = requestAnimationFrame(tick);
        const now = performance.now();
        const dt = Math.min(0.05, (now - last) / 1000);
        last = now;
        const live = latestRef.current;
        if (action) {
          action.paused = !live.playing || Boolean(dragRef.current);
          action.setLoop(live.loop ? THREE.LoopRepeat : THREE.LoopOnce, Infinity);
        }
        if (action && Number.isFinite(live.pendingSeek)) {
          seekClipAction(mixer, action, live.pendingSeek);
          live.pendingSeek = null;
        }
        if (mixer && live.playing && !dragRef.current) mixer.update(dt);
        if (action && live.onPlaybackTime) live.onPlaybackTime(action.time);
        if (!dragRef.current) placeWeaponPartGizmo(view, selectedNode(), live);
        view.gizmo?.updateScreenScale?.(camera);
        applyLiveEditorOrbitDamping(controls);
        controls.update();
        view.renderer.render(view.scene, camera);
      };
      tick();
    } catch {
      /* WebGL failure leaves an empty host. */
    }

    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      ro?.disconnect?.();
      mixer?.stopAllAction?.();
      visuals?.dispose?.();
      controls?.dispose?.();
      if (handlers) {
        canvas.removeEventListener('pointerdown', handlers.onPointerDown, true);
        canvas.removeEventListener('pointermove', handlers.onPointerMove, true);
        canvas.removeEventListener('pointerup', handlers.onPointerUp, true);
        canvas.removeEventListener('pointercancel', handlers.onPointerUp, true);
        canvas.removeEventListener('keydown', handlers.onKeyDown);
      }
      view?.dispose?.();
      if (canvas.parentNode === host) host.removeChild(canvas);
    };
  }, [definition, assetResolver]);

  useEffect(() => {
    onPoseApi?.({
      captureSelectedPose: () => latestRef.current.captureSelectedPose?.() || null,
    });
    return () => {
      onPoseApi?.(null);
    };
  }, [onPoseApi]);

  useEffect(() => {
    latestRef.current.clipDoc = clipDoc;
    latestRef.current.bindClip?.(clipDoc);
  }, [clipDoc]);

  useEffect(() => {
    const time = Number(seek?.time);
    if (!Number.isFinite(time)) return;
    latestRef.current.pendingSeek = time;
  }, [seek]);

  return <div className="bb-weapon-clip-preview" ref={hostRef} />;
}
