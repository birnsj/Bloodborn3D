import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { SceneView } from '../../runtime/SceneView.js';
import {
  createEquippedWeaponActorVisuals,
  syncWeaponSocketNodes,
  WEAPON_ANIM_ROOT_NAME,
} from '../../runtime/play/equippedWeaponVisuals.js';
import { animationDocToThreeClip } from './clipThreeBridge.js';
import { applyLiveEditorOrbitDamping } from '../editorSettingsPrefs.js';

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

/**
 * Motion Shop gun-only preview. Plays the selected clip on the same node names Play uses.
 */
export function WeaponClipPreview({
  definition,
  clipDoc = null,
  assetResolver = null,
  playing = true,
  loop = true,
  seek = null,
  onPlaybackTime = null,
}) {
  const hostRef = useRef(null);
  const latestRef = useRef({});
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

    try {
      view = new SceneView({ canvas, editMode: true });
      view.setGridVisible(false);
      if (assetResolver) view.setAssetResolver(assetResolver);
      const camera = view.camera;
      camera.near = 0.01;
      camera.far = 20;
      camera.updateProjectionMatrix();
      controls = new OrbitControls(camera, canvas);

      const root = new THREE.Group();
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

      void visuals.sync({
        definition,
        assetResolver,
        isCurrent: () => !disposed,
      }).then(() => {
        if (disposed) return;
        syncWeaponSocketNodes(visuals.root, definition.sockets);
        addLookOnlySocketHelpers(visuals.root, definition.sockets);
        frameWeapon(camera, controls, root);
        const clip = animationDocToThreeClip(latestRef.current.clipDoc);
        if (clip) {
          mixer = new THREE.AnimationMixer(root);
          action = mixer.clipAction(clip);
          action.setLoop(latestRef.current.loop ? THREE.LoopRepeat : THREE.LoopOnce, Infinity);
          action.clampWhenFinished = !latestRef.current.loop;
          action.play();
          action.paused = !latestRef.current.playing;
        }
      }).catch(() => {});

      const tick = () => {
        raf = requestAnimationFrame(tick);
        const now = performance.now();
        const dt = Math.min(0.05, (now - last) / 1000);
        last = now;
        const live = latestRef.current;
        if (action) {
          action.paused = !live.playing;
          action.setLoop(live.loop ? THREE.LoopRepeat : THREE.LoopOnce, Infinity);
        }
        if (action && Number.isFinite(live.pendingSeek)) {
          action.time = live.pendingSeek;
          mixer?.setTime?.(action.time);
          live.pendingSeek = null;
        }
        if (mixer && live.playing) mixer.update(dt);
        if (action && live.onPlaybackTime) live.onPlaybackTime(action.time);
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
      view?.dispose?.();
      if (canvas.parentNode === host) host.removeChild(canvas);
    };
  }, [definition, assetResolver, clipDoc]);

  useEffect(() => {
    // Seek is applied on the live action inside the tick via a one-shot stored on latestRef.
    const time = Number(seek?.time);
    if (!Number.isFinite(time)) return;
    latestRef.current.pendingSeek = time;
  }, [seek]);

  return <div className="bb-weapon-clip-preview" ref={hostRef} />;
}
