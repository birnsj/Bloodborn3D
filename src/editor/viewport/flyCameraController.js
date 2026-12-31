import * as THREE from 'three';
import { isOrthographicMode } from './viewportPrefs.js';
import { isOwnedMapKeyEvent } from '../ownedMap/ownedMapKeyboardScope.js';
import { resolvePointerInPanes, syncActivePaneCamera } from './viewportRuntimeBridge.js';
import {
  beginDualElevate,
  bothPrimaryButtonsHeld,
  endDualElevate,
  stepDualElevate,
} from './dualButtonElevate.js';

/**
 * Level Editor perspective camera input: WASD free-fly, RMB freelook, LMB+RMB strafe, Ctrl+move orbit.
 *
 * Moved out of the Viewport.jsx setup effect unchanged. It is created once per canvas attach, owns the
 * same per-attach scratch vectors the effect used to own, and works on the same refs Viewport shares with
 * its pointer handlers. Viewport still adds/removes the DOM listeners and runs the animation frame.
 *
 * @param {object} deps runtime, controls, canvas, shell, the shared camera input refs and setMarqueeScreen
 * @returns event handlers (onFlyKeyDown .. onContextMenu) and stepCamera(dt), called once per frame in edit
 */
export function createFlyCameraController({
  runtime,
  controls,
  canvas,
  shell,
  flyKeysRef,
  flyModeRef,
  lookRef,
  ctrlOrbitHeldRef,
  rmbLookHeldRef,
  rmbGestureRef,
  dualElevateRef,
  dragRef,
  viewportPrefsRef,
  shellSizeRef,
  editorSettingsRef,
  setViewportPrefsRef,
  openViewportContextMenuRef,
  setMarqueeScreen,
}) {
  const forward = new THREE.Vector3();
  const right = new THREE.Vector3();
  const worldUp = new THREE.Vector3(0, 1, 0);
  const move = new THREE.Vector3();
  const lookEuler = new THREE.Euler(0, 0, 0, 'YXZ');
  const activeCam = () => runtime.sceneView.camera;

  {
    const cam0 = activeCam();
    lookEuler.setFromQuaternion(cam0.quaternion, 'YXZ');
    lookRef.current.yaw = lookEuler.y;
    lookRef.current.pitch = lookEuler.x;
    lookRef.current.distance = cam0.position.distanceTo(controls.target) || 6;
  }

  const FLY_MOVE_KEYS = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyQ', 'KeyE']);
  const isFlyMoving = (keys) => {
    for (const code of FLY_MOVE_KEYS) {
      if (keys.has(code)) return true;
    }
    return false;
  };
  /** Shared integrator clock so look events + frame tick never double-apply dt. */
  let lastFlyIntegrTime = performance.now();

  const syncLookTarget = () => {
    const cam = activeCam();
    cam.getWorldDirection(forward);
    controls.target.copy(cam.position).addScaledVector(forward, lookRef.current.distance);
  };

  const applyLookRotation = () => {
    const { yaw, pitch } = lookRef.current;
    lookEuler.set(pitch, yaw, 0);
    activeCam().quaternion.setFromEuler(lookEuler);
    syncLookTarget();
  };

  const activeCameraMode = () => {
    const activePane = viewportPrefsRef.current.panes.find(
      (p) => p.id === viewportPrefsRef.current.activePaneId,
    );
    return activePane?.cameraMode || 'perspective';
  };

  /** Perspective: RMB is freelook. Ortho / isometric: RMB pans (no rotate). */
  const syncOrbitRightButton = () => {
    if (flyModeRef.current || runtime.mode !== 'edit') {
      controls.mouseButtons.RIGHT = -1;
      return;
    }
    controls.mouseButtons.RIGHT = isOrthographicMode(activeCameraMode())
      ? THREE.MOUSE.PAN
      : -1;
  };
  syncOrbitRightButton();

  /** Stop OrbitControls mid-drag so it can't fight WASD free-fly. */
  const suspendOrbitForFly = () => {
    controls.enabled = false;
    controls.state = -1; // OrbitControls STATE.NONE
    controls.mouseButtons.RIGHT = -1;
    if (controls._sphericalDelta) controls._sphericalDelta.set(0, 0, 0);
    if (controls._panOffset) controls._panOffset.set(0, 0, 0);
    if (Array.isArray(controls._pointers)) controls._pointers.length = 0;
  };

  /** Ctrl + mouse move orbit (no button). Matches OrbitControls pixel→angle scale. */
  const ctrlOrbitTrack = { primed: false, lastX: 0, lastY: 0 };
  const applyCtrlOrbit = (dx, dy) => {
    if (runtime.mode !== 'edit' || flyModeRef.current) return;
    if (isOrthographicMode(activeCameraMode())) return;
    const h = Math.max(1, canvas.clientHeight || shell.clientHeight || 1);
    const rotateSpeed = controls.rotateSpeed ?? 1;
    const scale = ((2 * Math.PI) / h) * rotateSpeed;
    if (typeof controls._rotateLeft === 'function') controls._rotateLeft(dx * scale);
    if (typeof controls._rotateUp === 'function') controls._rotateUp(dy * scale);
    controls.update();
  };

  const enterFlyMode = () => {
    if (flyModeRef.current) return;
    flyModeRef.current = true;
    suspendOrbitForFly();
    const cam = activeCam();
    lookEuler.setFromQuaternion(cam.quaternion, 'YXZ');
    lookRef.current.yaw = lookEuler.y;
    lookRef.current.pitch = lookEuler.x;
    lookRef.current.distance = Math.max(0.5, cam.position.distanceTo(controls.target));
    syncLookTarget();
  };

  const exitFlyMode = () => {
    if (!flyModeRef.current) return;
    flyModeRef.current = false;
    // RMB drag look can continue after WASD keys are released.
    if (!rmbLookHeldRef.current) {
      lookRef.current.active = false;
      lookRef.current.pointerId = null;
    }
    // Resume camera around the point currently in front of the camera.
    syncLookTarget();
    syncOrbitRightButton();
    controls.enabled = runtime.mode === 'edit' && !dragRef.current;
    controls.update();
  };

  const isTypingTarget = (el) => {
    if (!el || el === document.body || el === document.documentElement) return false;
    if (el.isContentEditable) return true;
    const tag = el.tagName;
    if (tag === 'TEXTAREA' || tag === 'SELECT') return true;
    if (tag !== 'INPUT') return false;
    // Number scrub fields should yield to WASD fly; text/search keep keyboard.
    const type = (el.type || 'text').toLowerCase();
    return type !== 'number' && type !== 'range';
  };

  const onFlyKeyDown = (e) => {
    // Keys pressed in Sky Works or the Prefab Editor move that editor's camera.
    if (isOwnedMapKeyEvent(e)) return;
    if (e.code === 'ControlLeft' || e.code === 'ControlRight') {
      ctrlOrbitHeldRef.current = true;
      ctrlOrbitTrack.primed = false;
      // Ctrl+move owns orbit — drop RMB freelook if it was active.
      if (rmbLookHeldRef.current) {
        rmbLookHeldRef.current = false;
        if (!flyModeRef.current) {
          lookRef.current.active = false;
          lookRef.current.pointerId = null;
        }
      }
      // Do not preventDefault — Ctrl+S / Ctrl+Z / multi-select must keep working.
      return;
    }

    // Alt is the duplicate modifier. Alt+D must not start free-fly.
    if (e.altKey || e.code === 'AltLeft' || e.code === 'AltRight') {
      if (e.code === 'AltLeft' || e.code === 'AltRight') {
        flyKeysRef.current.clear();
        if (!isFlyMoving(flyKeysRef.current)) exitFlyMode();
      }
      return;
    }

    const flyCodes = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyQ', 'KeyE', 'ShiftLeft', 'ShiftRight'];
    if (!flyCodes.includes(e.code)) return;

    // Text name fields keep typing; number fields blur so WASD can fly.
    if (isTypingTarget(e.target)) return;
    if (e.target?.tagName === 'INPUT' && e.target.type === 'number' && FLY_MOVE_KEYS.has(e.code)) {
      e.target.blur();
    }

    // Free-fly is perspective-only; orthographic panes pan + zoom only.
    if (isOrthographicMode(activeCameraMode())) return;

    // Important: handle e.repeat. After window blur clears flyKeys while WASD is
    // still held, browsers resume keydown repeats — ignoring them left fly dead
    // until the user released and pressed again.
    flyKeysRef.current.add(e.code);
    if (FLY_MOVE_KEYS.has(e.code)) {
      // Alone, W is Move and E is Rotate — do not start fly on those taps.
      // W/Q/E only drive the camera while already free-flying, holding RMB freelook,
      // or LMB+RMB strafe. A/S/D still start free-fly on their own.
      const gizmoOrElevateAlone = e.code === 'KeyW' || e.code === 'KeyQ' || e.code === 'KeyE';
      if (
        gizmoOrElevateAlone
        && !flyModeRef.current
        && !dualElevateRef.current.active
        && !rmbLookHeldRef.current
      ) {
        flyKeysRef.current.delete(e.code);
        return;
      }
      e.preventDefault();
      if (runtime.mode === 'edit') {
        enterFlyMode();
        // Key repeat (~OS rate) advances move between display frames while held.
        integrateFlyMove();
      }
    }
  };
  const onFlyKeyUp = (e) => {
    if (e.code === 'ControlLeft' || e.code === 'ControlRight') {
      ctrlOrbitHeldRef.current = false;
      ctrlOrbitTrack.primed = false;
    }
    flyKeysRef.current.delete(e.code);
    if (!isFlyMoving(flyKeysRef.current)) exitFlyMode();
  };
  // pointermove is heard on window. Browsers report the second button of an LMB+RMB
  // chord as a move, so only a press that began on this canvas may start the drag.
  let pressStartedOnCanvas = false;

  const clearFlyInputState = () => {
    pressStartedOnCanvas = false;
    flyKeysRef.current.clear();
    ctrlOrbitHeldRef.current = false;
    ctrlOrbitTrack.primed = false;
    rmbLookHeldRef.current = false;
    endDualElevate(dualElevateRef.current);
    exitFlyMode();
    lookRef.current.active = false;
    lookRef.current.pointerId = null;
    syncOrbitRightButton();
  };

  const stopFreeLookForDualMove = () => {
    // Dual-button translate must not yaw/pitch — kill any active freelook.
    lookRef.current.active = false;
    lookRef.current.pointerId = null;
  };

  const startDualElevate = (e) => {
    if (isOrthographicMode(activeCameraMode())) return;
    beginDualElevate(dualElevateRef.current, e.clientX, e.clientY);
    // Cancel pick / marquee / freelook — dual-button move owns the drag.
    dragRef.current = null;
    setMarqueeScreen(null);
    stopFreeLookForDualMove();
    if (rmbGestureRef.current) rmbGestureRef.current.moved = true;
    try {
      canvas.setPointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }
  };

  const applyDualElevateMove = (e) => {
    const elev = dualElevateRef.current;
    if (!elev.active && pressStartedOnCanvas && bothPrimaryButtonsHeld(e.buttons)) {
      startDualElevate(e);
    }
    if (!elev.active) return false;
    if (!bothPrimaryButtonsHeld(e.buttons)) {
      if (endDualElevate(elev) && rmbGestureRef.current) rmbGestureRef.current.moved = true;
      stopFreeLookForDualMove();
      return false;
    }
    // Keep freelook suppressed for the whole dual-button hold.
    stopFreeLookForDualMove();
    const prefs = editorSettingsRef.current;
    const delta = stepDualElevate(
      elev,
      e.clientX,
      e.clientY,
      prefs?.cameraFlySpeed ?? 450,
    );
    if (!delta || (delta.right === 0 && delta.up === 0)) return true;
    const cam = activeCam();
    cam.getWorldDirection(forward);
    forward.y = 0;
    if (forward.lengthSq() < 1e-8) {
      forward.set(0, 0, -1).applyQuaternion(cam.quaternion);
      forward.y = 0;
    }
    forward.normalize();
    right.crossVectors(forward, worldUp).normalize();
    if (right.lengthSq() < 1e-8) {
      right.setFromMatrixColumn(cam.matrixWorld, 0);
      right.y = 0;
      right.normalize();
    }
    cam.position.addScaledVector(right, delta.right);
    cam.position.addScaledVector(worldUp, delta.up);
    syncLookTarget();
    return true;
  };
  const onFlyBlur = () => {
    clearFlyInputState();
  };
  const onFlyVisibility = () => {
    if (typeof document !== 'undefined' && document.hidden) clearFlyInputState();
  };

  const LOOK_SENS_BASE = 0.009;
  const PITCH_LIMIT = Math.PI / 2 - 0.05;

  const beginFlyLook = (e) => {
    // Never start freelook while LMB+RMB translate is active.
    if (dualElevateRef.current.active || bothPrimaryButtonsHeld(e?.buttons)) return;
    const look = lookRef.current;
    look.active = true;
    look.pointerId = e.pointerId;
    look.lastX = e.clientX;
    look.lastY = e.clientY;
    const cam = activeCam();
    lookEuler.setFromQuaternion(cam.quaternion, 'YXZ');
    look.yaw = lookEuler.y;
    look.pitch = lookEuler.x;
    look.distance = Math.max(0.5, cam.position.distanceTo(controls.target));
  };

  const onLookPointerDown = (e) => {
    // Clicking the viewport steals focus from Details number fields so WASD works.
    const ae = document.activeElement;
    if (ae?.tagName === 'INPUT' && ae.type === 'number') ae.blur();
    if (runtime.mode !== 'edit') return;
    pressStartedOnCanvas = true;

    // LMB while RMB is held → dual-button move (same as RMB while LMB held).
    if (
      e.button === 0
      && rmbLookHeldRef.current
      && !ctrlOrbitHeldRef.current
      && !e.ctrlKey
      && !e.metaKey
      && !isOrthographicMode(activeCameraMode())
    ) {
      startDualElevate(e);
      return;
    }

    if (e.button !== 2) return;
    // Ctrl+move is orbit; don't treat as context / freelook start.
    if (ctrlOrbitHeldRef.current || e.ctrlKey || e.metaKey) return;

    // Activate the pane under the cursor *before* choosing freelook vs orbit.
    // Otherwise RMB on perspective after an ortho pane was active never starts
    // look (common in multi-viewport subtractive brush editing).
    {
      const shellRect = shell.getBoundingClientRect();
      const { width, height } = shellSizeRef.current;
      const hit = resolvePointerInPanes(
        viewportPrefsRef.current,
        width,
        height,
        e.clientX,
        e.clientY,
        shellRect,
      );
      if (hit.paneId && hit.paneId !== viewportPrefsRef.current.activePaneId) {
        const next = { ...viewportPrefsRef.current, activePaneId: hit.paneId };
        setViewportPrefsRef.current?.(next);
        syncActivePaneCamera(runtime.sceneView, viewportPrefsRef.current, controls, {
          flying: flyModeRef.current,
          settings: editorSettingsRef.current,
        });
        syncOrbitRightButton();
      }
    }

    rmbGestureRef.current = {
      pointerId: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      moved: false,
    };

    // Perspective only for freelook — ortho RMB is OrbitControls pan.
    if (isOrthographicMode(activeCameraMode())) return;

    // Defer beginFlyLook until the pointer moves past a small threshold so a
    // short right-click can open the actor context menu instead.
    rmbLookHeldRef.current = true;
    // LMB already down → dual-button move instead of freelook.
    if (bothPrimaryButtonsHeld(e.buttons)) {
      startDualElevate(e);
      return;
    }
    try {
      canvas.setPointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }
  };
  const onLookPointerMove = (e) => {
    if (!e.buttons) pressStartedOnCanvas = false;
    if (runtime.mode !== 'edit') return;

    // LMB+RMB: strafe / up-down without turning (before freelook / Ctrl-orbit).
    if (
      (dualElevateRef.current.active || bothPrimaryButtonsHeld(e.buttons))
      && !isOrthographicMode(activeCameraMode())
    ) {
      if (applyDualElevateMove(e)) return;
    }

    // Perspective: hold Ctrl and move the mouse to orbit — no button required.
    if (
      ctrlOrbitHeldRef.current
      && !flyModeRef.current
      && !dualElevateRef.current.active
      && !isOrthographicMode(activeCameraMode())
    ) {
      if (!ctrlOrbitTrack.primed) {
        ctrlOrbitTrack.lastX = e.clientX;
        ctrlOrbitTrack.lastY = e.clientY;
        ctrlOrbitTrack.primed = true;
        return;
      }
      const odx = e.clientX - ctrlOrbitTrack.lastX;
      const ody = e.clientY - ctrlOrbitTrack.lastY;
      ctrlOrbitTrack.lastX = e.clientX;
      ctrlOrbitTrack.lastY = e.clientY;
      if (odx !== 0 || ody !== 0) applyCtrlOrbit(odx, ody);
      return;
    }

    const gesture = rmbGestureRef.current;
    if (gesture && gesture.pointerId === e.pointerId && !gesture.moved) {
      const dist = Math.hypot(e.clientX - gesture.x, e.clientY - gesture.y);
      if (dist >= 5) {
        gesture.moved = true;
        if (rmbLookHeldRef.current && !isOrthographicMode(activeCameraMode())) {
          beginFlyLook(e);
        }
      } else if (rmbLookHeldRef.current && !lookRef.current.active) {
        return;
      }
    }

    // Dual-button translate owns the mouse — no free turn.
    if (dualElevateRef.current.active || bothPrimaryButtonsHeld(e.buttons)) {
      stopFreeLookForDualMove();
      return;
    }

    const looking = flyModeRef.current || rmbLookHeldRef.current;
    if (!looking) return;
    const look = lookRef.current;
    // WASD free-fly: mouse looks without a button. RMB drag: look while held.
    if (!look.active) {
      if (!gesture?.moved && rmbLookHeldRef.current) return;
      beginFlyLook(e);
    }
    if (dualElevateRef.current.active) {
      stopFreeLookForDualMove();
      return;
    }
    if (look.pointerId != null && e.pointerId !== look.pointerId) return;
    const dx = e.clientX - look.lastX;
    const dy = e.clientY - look.lastY;
    look.lastX = e.clientX;
    look.lastY = e.clientY;
    if (dx === 0 && dy === 0) return;
    const prefs = editorSettingsRef.current;
    const lookSens = LOOK_SENS_BASE * (prefs?.cameraFlyLookSensitivity ?? 1);
    const ySign = prefs?.cameraInvertY ? -1 : 1;
    look.yaw -= dx * lookSens;
    look.pitch -= dy * lookSens * ySign;
    look.pitch = Math.max(-PITCH_LIMIT, Math.min(PITCH_LIMIT, look.pitch));
    applyLookRotation();
    // Advance WASD on the same events as look so move isn't stuck to display Hz alone.
    if (flyModeRef.current) integrateFlyMove();
  };
  const onLookPointerUp = (e) => {
    if (!e.buttons) pressStartedOnCanvas = false;
    if (dualElevateRef.current.active && !bothPrimaryButtonsHeld(e.buttons)) {
      if (endDualElevate(dualElevateRef.current) && rmbGestureRef.current) {
        rmbGestureRef.current.moved = true;
      }
    }
    if (e.button != null && e.button !== 2) return;
    const gesture = rmbGestureRef.current;
    rmbGestureRef.current = null;

    if (rmbLookHeldRef.current) {
      rmbLookHeldRef.current = false;
      // Keep mouse look if still WASD flying; otherwise end the RMB look session.
      if (!flyModeRef.current) {
        lookRef.current.active = false;
        lookRef.current.pointerId = null;
        try {
          canvas.releasePointerCapture(e.pointerId);
        } catch {
          /* ignore */
        }
      }
    }

    // Short right-click (no meaningful drag) → context menu.
    if (gesture && !gesture.moved && runtime.mode === 'edit') {
      openViewportContextMenuRef.current(gesture.x, gesture.y);
    }
  };
  const onContextMenu = (e) => {
    e.preventDefault();
  };

  /**
   * Integrate WASD using wall-clock dt (look pointermove + frame tick share this).
   * When looking while flying, move advances on the same events as look so path
   * follows yaw/pitch instead of one stale direction per display frame.
   */
  const integrateFlyMove = (now = performance.now()) => {
    const keys = flyKeysRef.current;
    if (!flyModeRef.current || !isFlyMoving(keys)) {
      lastFlyIntegrTime = now;
      return false;
    }
    let dt = (now - lastFlyIntegrTime) / 1000;
    lastFlyIntegrTime = now;
    if (!(dt > 0)) return false;
    dt = Math.min(0.05, dt);

    const cam = runtime.sceneView.camera;
    cam.getWorldDirection(forward);
    forward.normalize();
    right.crossVectors(forward, worldUp).normalize();
    if (right.lengthSq() < 1e-6) {
      right.setFromMatrixColumn(cam.matrixWorld, 0).normalize();
    }
    move.set(0, 0, 0);
    if (keys.has('KeyW')) move.add(forward);
    if (keys.has('KeyS')) move.sub(forward);
    if (keys.has('KeyD')) move.add(right);
    if (keys.has('KeyA')) move.sub(right);
    if (keys.has('KeyE')) move.add(worldUp);
    if (keys.has('KeyQ')) move.sub(worldUp);
    if (move.lengthSq() <= 0) return false;

    const prefs = editorSettingsRef.current;
    const flySpeed = prefs?.cameraFlySpeed ?? 450;
    const flyBoost = prefs?.cameraFlyBoost ?? 2.75;
    const boost = keys.has('ShiftLeft') || keys.has('ShiftRight') ? flyBoost : 1;
    move.normalize().multiplyScalar(flySpeed * boost * dt * 0.01);
    cam.position.add(move);
    syncLookTarget();
    return true;
  };

  /** Per-frame: WASD movement while flying, otherwise keep OrbitControls in sync. */
  const stepCamera = (_dt) => {
    if (flyModeRef.current && isFlyMoving(flyKeysRef.current)) {
      integrateFlyMove();
    } else if (
      !flyModeRef.current
      && !rmbLookHeldRef.current
      && !dualElevateRef.current.active
      && !lookRef.current.active
      && !ctrlOrbitHeldRef.current
    ) {
      // Keep OrbitControls in sync so Camera Damping can coast after a drag.
      // Skip while Ctrl orbit / RMB / LMB+RMB elevate / WASD freelook owns the camera.
      controls.update();
    } else {
      lastFlyIntegrTime = performance.now();
    }
  };

  return {
    onFlyKeyDown,
    onFlyKeyUp,
    onFlyBlur,
    onFlyVisibility,
    onLookPointerDown,
    onLookPointerMove,
    onLookPointerUp,
    onContextMenu,
    stepCamera,
  };
}
