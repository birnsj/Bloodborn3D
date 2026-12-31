import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { toEditorUnits } from '../../core/units.js';
import { SceneView } from '../../runtime/SceneView.js';
import { PlayerPawn } from '../../runtime/play/PlayerPawn.js';
import { applyPawnHierarchy } from '../../runtime/play/applyPawnHierarchy.js';
import {
  applyWeaponAttachPose,
  attachEquippedWeaponVisuals,
} from '../../runtime/play/equippedWeaponVisuals.js';
import { createEquippedWeaponAnimator } from '../../runtime/play/equippedWeaponAnimator.js';
import { createEquippedWeaponAim } from '../../runtime/play/equippedWeaponAim.js';
import { createEquippedWeaponMuzzleFlash } from '../../runtime/play/equippedWeaponMuzzleFlash.js';
import { loadResolvedPlayWeaponPrefab } from '../../runtime/play/playWeapon.js';
import { getAnimation } from '../../io/animationsClient.js';
import { useEditor } from '../EditorContext.jsx';
import { useEditorSettings } from '../EditorSettingsContext.jsx';
import { useAssetBrowser } from '../assets/AssetBrowserContext.jsx';
import {
  applyWeaponAttachGizmoSample,
  cloneWeaponAttach,
  letterboxSize,
  resolveFirstPersonPreviewSetup,
  weaponAttachEquals,
} from './prefabFirstPersonPreview.js';

function pointerNorm(event, canvas) {
  const rect = canvas.getBoundingClientRect();
  const nx = ((event.clientX - rect.left) / Math.max(rect.width, 1)) * 2 - 1;
  const ny = -((event.clientY - rect.top) / Math.max(rect.height, 1)) * 2 + 1;
  return { nx, ny };
}

function placeHoldGizmo(view, hold, { transformMode, gizmoSpace }) {
  if (!view?.gizmo) return;
  if (!hold) {
    view.gizmo.setVisible(false);
    return;
  }
  const world = new THREE.Vector3();
  hold.getWorldPosition(world);
  const euler = new THREE.Euler().setFromQuaternion(hold.getWorldQuaternion(new THREE.Quaternion()), 'XYZ');
  const state = {
    position: {
      x: toEditorUnits(world.x),
      y: toEditorUnits(world.y),
      z: toEditorUnits(world.z),
    },
  };
  view.setScaleHandleStyle?.('gizmo');
  view.setGizmoSpace?.(gizmoSpace);
  view.setTransformMode?.(transformMode);
  view.gizmo.setLocalRotation({
    x: THREE.MathUtils.radToDeg(euler.x),
    y: THREE.MathUtils.radToDeg(euler.y),
    z: THREE.MathUtils.radToDeg(euler.z),
  });
  view.gizmo.update([state], state);
}

/**
 * First-person Prefab Editor preview: Play camera + equipped weapon hold.
 * Gizmo edits write Player.weaponAttach only.
 */
export function PrefabFirstPersonPreview({
  player,
  aspectId = 'fit',
  disabled = false,
  onWeaponAttachLive,
  onWeaponAttachCommit,
}) {
  const { transformMode, gizmoSpace, gridSize, gridSnap, mode } = useEditor();
  const { settings } = useEditorSettings();
  const { assetResolver, getControllerDefinition, getPrefabDefinition } = useAssetBrowser();
  const hostRef = useRef(null);
  const frameRef = useRef(null);
  const webglNoteRef = useRef(null);
  const viewRef = useRef(null);
  const pawnRef = useRef(null);
  const holdRef = useRef(null);
  const visualsRef = useRef(null);
  const animRef = useRef(null);
  const aimRef = useRef(null);
  const flashRef = useRef(null);
  const aimingRef = useRef(false);
  const dragRef = useRef(null);
  const latestRef = useRef({});
  const [status, setStatus] = useState('');
  const [canFire, setCanFire] = useState(false);
  const [canWalk, setCanWalk] = useState(false);
  const [walking, setWalking] = useState(false);
  const [canAim, setCanAim] = useState(false);
  const [aiming, setAiming] = useState(false);

  useEffect(() => {
    latestRef.current = {
      player,
      aspectId,
      disabled,
      transformMode,
      gizmoSpace,
      gridSize,
      gridSnap,
      mode,
      rotationSnapDegrees: settings?.rotationSnapDegrees ?? 5,
      scaleSnapIncrement: settings?.scaleSnapIncrement ?? 0.1,
      assetResolver,
      getControllerDefinition,
      getPrefabDefinition,
      onWeaponAttachLive,
      onWeaponAttachCommit,
    };
  });

  useEffect(() => {
    const host = hostRef.current;
    const frame = frameRef.current;
    if (!host || !frame) return undefined;

    const canvas = document.createElement('canvas');
    canvas.className = 'bb-owned-map-viewport__canvas';
    canvas.tabIndex = 0;
    frame.appendChild(canvas);

    let view = null;
    let raf = 0;
    let ro = null;
    let handlers = null;
    if (webglNoteRef.current) webglNoteRef.current.hidden = true;

    try {
      view = new SceneView({ canvas, editMode: true });
      view.setGridVisible(false);
      viewRef.current = view;
      if (latestRef.current.assetResolver) view.setAssetResolver(latestRef.current.assetResolver);

      const resize = () => {
        const box = letterboxSize(host.clientWidth, host.clientHeight, latestRef.current.aspectId);
        frame.style.width = `${box.width}px`;
        frame.style.height = `${box.height}px`;
        frame.style.left = `${box.left}px`;
        frame.style.top = `${box.top}px`;
        const w = Math.max(1, Math.round(box.width));
        const h = Math.max(1, Math.round(box.height));
        view.setSize(w, h);
        pawnRef.current?.setAspect?.(w / h);
      };

      const onPointerDown = (e) => {
        canvas.focus?.({ preventScroll: true });
        if (e.button !== 0) return;
        const current = latestRef.current;
        if (current.disabled || current.mode !== 'edit') return;
        const hold = holdRef.current;
        const camera = pawnRef.current?.camera;
        if (!hold || !camera || !view.gizmo) return;
        placeHoldGizmo(view, hold, current);
        const { nx, ny } = pointerNorm(e, canvas);
        view.gizmo.updateScreenScale?.(camera);
        const hit = view.pickGizmo?.(nx, ny, camera);
        if (!hit || (hit.kind !== 'move' && hit.kind !== 'rotate' && hit.kind !== 'scale')) return;
        const raycaster = view.getRaycaster(nx, ny, camera);
        view.gizmo.beginDrag(hit, raycaster.ray);
        dragRef.current = {
          type: hit.kind,
          axis: hit.axis,
          startAttach: cloneWeaponAttach(current.player?.weaponAttach),
          camera,
        };
        try {
          e.currentTarget?.setPointerCapture?.(e.pointerId);
        } catch {
          /* ignore */
        }
        e.preventDefault();
        e.stopPropagation();
      };

      const onPointerMove = (e) => {
        const drag = dragRef.current;
        if (!drag) return;
        const current = latestRef.current;
        const camera = drag.camera || pawnRef.current?.camera;
        const { nx, ny } = pointerNorm(e, canvas);
        const raycaster = view.getRaycaster(nx, ny, camera);
        const sample = view.gizmo?.sampleDrag?.(raycaster.ray);
        if (!sample) return;
        const next = applyWeaponAttachGizmoSample(drag.startAttach, drag, sample, {
          gizmoSpace: current.gizmoSpace,
          gridSnap: current.gridSnap,
          gridSize: current.gridSize,
          rotationSnapDegrees: current.rotationSnapDegrees,
          scaleSnapIncrement: current.scaleSnapIncrement,
          altKey: e.altKey,
        });
        drag.lastAttach = next;
        if (holdRef.current) applyWeaponAttachPose(holdRef.current, next);
        current.onWeaponAttachLive?.(next);
        placeHoldGizmo(view, holdRef.current, current);
      };

      const onPointerUp = (e) => {
        const drag = dragRef.current;
        if (!drag) return;
        dragRef.current = null;
        view.gizmo?.endDrag?.();
        const current = latestRef.current;
        const next = cloneWeaponAttach(current.player?.weaponAttach);
        const committed = cloneWeaponAttach(drag.lastAttach || next);
        if (!weaponAttachEquals(drag.startAttach, committed)) {
          current.onWeaponAttachCommit?.(committed, drag.startAttach);
        }
        try {
          e.currentTarget?.releasePointerCapture?.(e.pointerId);
        } catch {
          /* ignore */
        }
      };

      handlers = { onPointerDown, onPointerMove, onPointerUp };
      canvas.addEventListener('pointerdown', onPointerDown, true);
      canvas.addEventListener('pointermove', onPointerMove, true);
      canvas.addEventListener('pointerup', onPointerUp, true);
      canvas.addEventListener('pointercancel', onPointerUp, true);

      resize();
      ro = new ResizeObserver(resize);
      ro.observe(host);

      let lastTick = performance.now();
      const tick = () => {
        raf = requestAnimationFrame(tick);
        const now = performance.now();
        const dt = Math.min((now - lastTick) / 1000, 0.05);
        lastTick = now;
        const aim = aimRef.current;
        if (aim) {
          aim.update(dt, aimingRef.current && !animRef.current?.isHolstered?.());
          animRef.current?.setMotionScale?.(aim.getMotionScale());
        }
        animRef.current?.update?.(dt);
        flashRef.current?.update(dt);
        const current = latestRef.current;
        const livePawn = pawnRef.current;
        if (!livePawn?.camera) {
          view.render();
          return;
        }
        if (!dragRef.current) {
          placeHoldGizmo(view, holdRef.current, current);
        }
        livePawn.camera.updateMatrixWorld(true);
        view.render(livePawn.camera);
      };
      tick();
    } catch {
      viewRef.current = null;
      if (webglNoteRef.current) webglNoteRef.current.hidden = false;
      if (canvas.parentNode === frame) frame.removeChild(canvas);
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
      animRef.current?.dispose?.();
      animRef.current = null;
      aimRef.current = null;
      flashRef.current?.dispose();
      flashRef.current = null;
      visualsRef.current?.dispose?.();
      visualsRef.current = null;
      holdRef.current = null;
      pawnRef.current?.dispose?.();
      pawnRef.current = null;
      view?.dispose?.();
      viewRef.current = null;
      if (canvas.parentNode === frame) frame.removeChild(canvas);
    };
  }, []);

  useEffect(() => {
    const view = viewRef.current;
    if (!view) return undefined;
    let cancelled = false;
    const generation = { live: true };

    const run = async () => {
      if (!viewRef.current) return;
      const currentPlayer = latestRef.current.player;
      if (!currentPlayer?.controllerAssetId) {
        setStatus('Assign a first-person Controller to preview.');
        return;
      }
      const controllerDoc = await getControllerDefinition(currentPlayer.controllerAssetId);
      if (cancelled) return;
      const setup = resolveFirstPersonPreviewSetup(controllerDoc);
      if (!setup) {
        setStatus('First Person preview needs a first-person Controller.');
        return;
      }

      animRef.current?.dispose?.();
      animRef.current = null;
      setCanFire(false);
      setCanWalk(false);
      setWalking(false);
      aimRef.current = null;
      flashRef.current?.dispose();
      flashRef.current = null;
      aimingRef.current = false;
      setCanAim(false);
      setAiming(false);
      visualsRef.current?.dispose?.();
      visualsRef.current = null;
      holdRef.current = null;
      pawnRef.current?.dispose?.();
      pawnRef.current = null;

      const pawn = new PlayerPawn({ scene: view.scene, fov: setup.fov });
      pawn.setAspect((view._size?.width || 1) / Math.max(view._size?.height || 1, 1));
      applyPawnHierarchy(pawn, setup.hierarchy);
      pawn.setPerspectiveFov(setup.fov);
      pawn.setFirstPersonEye(setup.eyeHeight, setup.capsuleHeight);
      pawn.root.rotation.set(0, 0, 0);
      pawn.camera.rotation.set(0, 0, 0);
      pawn.camera.near = setup.near;
      pawn.camera.far = setup.far;
      pawn.camera.updateProjectionMatrix();
      pawnRef.current = pawn;

      const weaponId = currentPlayer.startingWeaponPrefabId;
      if (!weaponId) {
        setStatus('No starting Weapon.');
        return;
      }
      const definition = await loadResolvedPlayWeaponPrefab({
        getPrefabDefinition,
        ...assetResolver,
      }, weaponId);
      if (cancelled || !generation.live) return;
      if (!definition?.actors?.length) {
        setStatus('Starting Weapon has no actors to draw.');
        return;
      }
      const attached = await attachEquippedWeaponVisuals({
        camera: pawn.camera,
        definition,
        weaponAttach: currentPlayer.weaponAttach,
        assetResolver,
        isCurrent: () => !cancelled && generation.live && pawnRef.current === pawn,
      });
      if (cancelled || !generation.live) {
        attached?.dispose?.();
        return;
      }
      visualsRef.current = attached;
      holdRef.current = attached?.hold || null;
      if (attached?.hold) {
        aimRef.current = createEquippedWeaponAim({ camera: pawn.camera, visuals: attached, definition });
        setCanAim(Boolean(aimRef.current));
        void createEquippedWeaponMuzzleFlash({
          camera: pawn.camera,
          visuals: attached,
          definition,
          assetResolver,
        }).then((flash) => {
          if (cancelled || visualsRef.current !== attached) {
            flash?.dispose();
            return;
          }
          flashRef.current = flash;
          if (flash) setCanFire(true);
        }).catch(() => {});
        const animator = await createEquippedWeaponAnimator({
          hold: attached.hold,
          fireAnimationId: definition?.weapon?.fireAnimationId,
          equipAnimationId: definition?.weapon?.equipAnimationId,
          reloadAnimationId: definition?.weapon?.reloadAnimationId,
          holsterAnimationId: definition?.weapon?.holsterAnimationId,
          idleAnimationId: definition?.weapon?.idleAnimationId,
          walkAnimationId: definition?.weapon?.walkAnimationId,
          resolveAnimation: async (id) => {
            const result = await getAnimation(id);
            return result?.animation || null;
          },
          isCurrent: () => !cancelled && generation.live && pawnRef.current === pawn,
        });
        if (cancelled || !generation.live) {
          animator?.dispose?.();
          attached?.dispose?.();
          return;
        }
        animRef.current = animator;
        setCanFire(Boolean(animator));
        setCanWalk(Boolean(animator?.hasWalk?.()));
        animator?.playEquip?.();
      }
      setStatus(attached ? '' : 'Could not draw the starting Weapon.');
    };

    void run();
    return () => {
      cancelled = true;
      generation.live = false;
    };
  }, [
    player?.controllerAssetId,
    player?.startingWeaponPrefabId,
    getControllerDefinition,
    getPrefabDefinition,
    assetResolver,
  ]);

  useEffect(() => {
    if (dragRef.current) return;
    if (holdRef.current) applyWeaponAttachPose(holdRef.current, player?.weaponAttach);
  }, [player?.weaponAttach]);

  useEffect(() => {
    const host = hostRef.current;
    const frame = frameRef.current;
    const view = viewRef.current;
    if (!host || !frame || !view) return;
    const box = letterboxSize(host.clientWidth, host.clientHeight, aspectId);
    frame.style.width = `${box.width}px`;
    frame.style.height = `${box.height}px`;
    frame.style.left = `${box.left}px`;
    frame.style.top = `${box.top}px`;
    const w = Math.max(1, Math.round(box.width));
    const h = Math.max(1, Math.round(box.height));
    view.setSize(w, h);
    pawnRef.current?.setAspect?.(w / h);
  }, [aspectId]);

  return (
    <div className="bb-owned-map-viewport bb-owned-map-viewport--divided bb-prefab-fp-preview" aria-label="First Person preview">
      <div ref={hostRef} className="bb-prefab-fp-preview__host">
        <div ref={frameRef} className="bb-prefab-fp-preview__frame" />
      </div>
      <p className="bb-owned-map-viewport__hint bb-muted">
        <span ref={webglNoteRef} hidden>This preview needs WebGL. </span>
        {status || 'First Person — W/E/R move·rotate·scale the weapon hold'}
      </p>
      <div className="bb-prefab-fp-preview__actions">
        <button
          type="button"
          className="bb-btn"
          disabled={disabled || !canFire}
          onClick={() => animRef.current?.playEquip?.()}
        >
          Equip
        </button>
        <button
          type="button"
          className="bb-btn"
          disabled={disabled || !canFire}
          onClick={() => {
            animRef.current?.playFire?.();
            flashRef.current?.fire();
          }}
        >
          Fire
        </button>
        <button
          type="button"
          className="bb-btn"
          disabled={disabled || !canFire}
          onClick={() => animRef.current?.playReload?.()}
        >
          Reload
        </button>
        <button
          type="button"
          className="bb-btn"
          disabled={disabled || !canFire}
          onClick={() => animRef.current?.playHolster?.()}
        >
          Holster
        </button>
        <button
          type="button"
          className={`bb-btn${walking ? ' is-active' : ''}`}
          aria-pressed={walking}
          disabled={disabled || !canWalk}
          onClick={() => {
            animRef.current?.setWalking?.(!walking);
            setWalking(!walking);
          }}
        >
          Walk
        </button>
        <button
          type="button"
          className={`bb-btn${aiming ? ' is-active' : ''}`}
          aria-pressed={aiming}
          disabled={disabled || !canAim}
          onClick={() => {
            aimingRef.current = !aiming;
            setAiming(!aiming);
          }}
        >
          Aim
        </button>
      </div>
    </div>
  );
}
