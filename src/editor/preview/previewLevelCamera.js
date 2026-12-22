import * as THREE from 'three';
import { ViewHelper } from 'three/addons/helpers/ViewHelper.js';
import { hideViewHelperNegativeAxes } from '../../runtime/sceneView/shared.js';
import {
  beginDualElevate,
  bothPrimaryButtonsHeld,
  createDualElevateState,
  endDualElevate,
  stepDualElevate,
} from '../viewport/dualButtonElevate.js';

const VIEW_HELPER_DIM = 128;
const VIEW_HELPER_MARGIN = 8;
const LOOK_SENS = 0.009;
const PITCH_LIMIT = Math.PI / 2 - 0.05;
const FLY_KEYS = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyQ', 'KeyE']);
/** Same pixel→meter scale as Level free-fly dual-button elevate. */
const DUAL_ELEVATE_FLY_SPEED = 450;

/** True when keyboard should go to a form control, not WASD fly. */
export function isPreviewTypingTarget(el) {
  if (!el || el === document.body || el === document.documentElement) return false;
  const tag = el.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (el.isContentEditable) return true;
  const editableAttr = el.getAttribute?.('contenteditable');
  if (editableAttr != null && editableAttr !== 'false') return true;
  return Boolean(el.closest?.('input, textarea, select, [contenteditable="true"]'));
}

/**
 * Bind OrbitControls like the Level perspective pane:
 * LMB is free for picking (no orbit), RMB freelooks, Ctrl+move orbits,
 * LMB+RMB strafes / elevates, middle-mouse pans, wheel zooms.
 */
export function configurePreviewOrbitLikeLevel(controls, { keepDamping = false } = {}) {
  if (!controls) return;
  controls.enableRotate = true;
  controls.enablePan = true;
  controls.enableZoom = true;
  controls.screenSpacePanning = true;
  if (!keepDamping) controls.enableDamping = false;
  controls.mouseButtons = {
    LEFT: -1,
    MIDDLE: THREE.MOUSE.PAN,
    RIGHT: -1,
  };
  controls.touches = {
    ONE: THREE.TOUCH.ROTATE,
    TWO: THREE.TOUCH.DOLLY_PAN,
  };
  controls.minPolarAngle = 0;
  controls.maxPolarAngle = Math.PI;
}

/**
 * Classic OrbitControls (pre–Level-like preview): LMB orbit, RMB pan, wheel zoom.
 * Used when the Measuring Rig bar **Orbit** checkbox is on.
 */
export function configurePreviewOrbitClassic(controls, { keepDamping = false } = {}) {
  if (!controls) return;
  controls.enableRotate = true;
  controls.enablePan = true;
  controls.enableZoom = true;
  controls.screenSpacePanning = true;
  if (!keepDamping) controls.enableDamping = false;
  controls.mouseButtons = {
    LEFT: THREE.MOUSE.ROTATE,
    MIDDLE: THREE.MOUSE.DOLLY,
    RIGHT: THREE.MOUSE.PAN,
  };
  controls.touches = {
    ONE: THREE.TOUCH.ROTATE,
    TWO: THREE.TOUCH.DOLLY_PAN,
  };
  controls.minPolarAngle = 0;
  controls.maxPolarAngle = Math.PI;
}

/**
 * Level-like camera input + corner ViewHelper for standalone preview canvases
 * (Animation, Characters, Meshy/Tripo, Asset Viewer).
 *
 * RMB freelook · LMB+RMB strafe / elevate (world Y) · Ctrl+move orbit · MMB pan · WASD/QE.
 *
 * @param {object} opts
 * @param {THREE.PerspectiveCamera} opts.camera
 * @param {HTMLCanvasElement} opts.canvas
 * @param {import('three/addons/controls/OrbitControls.js').OrbitControls} opts.controls
 * @param {THREE.WebGLRenderer} opts.renderer
 * @param {() => boolean} [opts.isBlocked] return true to ignore camera input (e.g. gizmo drag)
 * @param {number} [opts.flySpeed] scene units per second for WASD while the canvas is focused
 * @param {() => number} [opts.getFlySpeed] live fly speed (overrides `flySpeed` when set)
 * @param {() => number} [opts.getFlyBoost] Shift multiplier while free-flying (Level default 2.75)
 * @param {() => ({ x: number, y: number, width: number, height: number }|null)} [opts.getOverlayScissor]
 *   Active pane scissor in WebGL bottom-left CSS px (multi-viewport). Null = full canvas.
 * @returns {{ update: (dt: number) => void, renderOverlay: () => void, dispose: () => void }}
 */
export function attachPreviewLevelCamera({
  camera,
  canvas,
  controls,
  renderer,
  isBlocked = () => false,
  flySpeed = 2.5,
  getFlySpeed = null,
  getFlyBoost = null,
  getOverlayScissor = null,
}) {
  configurePreviewOrbitLikeLevel(controls, {
    keepDamping: Boolean(controls.enableDamping),
  });

  const helper = new ViewHelper(camera, canvas);
  helper.setLabels?.('X', 'Y', 'Z');
  hideViewHelperNegativeAxes(helper);

  const lookEuler = new THREE.Euler(0, 0, 0, 'YXZ');
  const forward = new THREE.Vector3();
  const right = new THREE.Vector3();
  const worldUp = new THREE.Vector3(0, 1, 0);
  const move = new THREE.Vector3();

  const look = {
    active: false,
    pointerId: null,
    lastX: 0,
    lastY: 0,
    yaw: 0,
    pitch: 0,
    distance: 2,
  };
  const ctrlOrbit = { held: false, primed: false, lastX: 0, lastY: 0 };
  const dualElevate = createDualElevateState();
  const keys = new Set();
  let canvasFocused = false;

  const syncLookTarget = () => {
    camera.getWorldDirection(forward);
    controls.target.copy(camera.position).addScaledVector(forward, look.distance);
  };

  const stopFreeLook = () => {
    look.active = false;
    look.pointerId = null;
  };

  const startDualElevate = (e) => {
    beginDualElevate(dualElevate, e.clientX, e.clientY);
    stopFreeLook();
    try {
      canvas.setPointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }
  };

  const applyDualElevateMove = (e) => {
    if (!dualElevate.active && bothPrimaryButtonsHeld(e.buttons)) startDualElevate(e);
    if (!dualElevate.active) return false;
    if (!bothPrimaryButtonsHeld(e.buttons)) {
      endDualElevate(dualElevate);
      stopFreeLook();
      return false;
    }
    stopFreeLook();
    const delta = stepDualElevate(
      dualElevate,
      e.clientX,
      e.clientY,
      DUAL_ELEVATE_FLY_SPEED,
    );
    if (!delta || (delta.right === 0 && delta.up === 0)) return true;
    camera.getWorldDirection(forward);
    forward.y = 0;
    if (forward.lengthSq() < 1e-8) {
      forward.set(0, 0, -1).applyQuaternion(camera.quaternion);
      forward.y = 0;
    }
    forward.normalize();
    right.crossVectors(forward, worldUp).normalize();
    if (right.lengthSq() < 1e-8) {
      right.setFromMatrixColumn(camera.matrixWorld, 0);
      right.y = 0;
      right.normalize();
    }
    camera.position.addScaledVector(right, delta.right);
    camera.position.addScaledVector(worldUp, delta.up);
    syncLookTarget();
    beginLookFromCamera();
    return true;
  };

  const applyLookRotation = () => {
    lookEuler.set(look.pitch, look.yaw, 0);
    camera.quaternion.setFromEuler(lookEuler);
    syncLookTarget();
  };

  const beginLookFromCamera = () => {
    lookEuler.setFromQuaternion(camera.quaternion, 'YXZ');
    look.yaw = lookEuler.y;
    look.pitch = lookEuler.x;
    look.distance = Math.max(0.25, camera.position.distanceTo(controls.target));
  };

  const applyCtrlOrbit = (dx, dy) => {
    const h = Math.max(1, canvas.clientHeight || 1);
    const rotateSpeed = controls.rotateSpeed ?? 1;
    const scale = ((2 * Math.PI) / h) * rotateSpeed;
    if (typeof controls._rotateLeft === 'function') controls._rotateLeft(dx * scale);
    if (typeof controls._rotateUp === 'function') controls._rotateUp(dy * scale);
    controls.update();
    beginLookFromCamera();
  };

  /** Bottom-right of the active pane (or the whole canvas in single layout). */
  const resolveHelperCorner = () => {
    const scissor = typeof getOverlayScissor === 'function' ? getOverlayScissor() : null;
    if (scissor && scissor.width > 0 && scissor.height > 0) {
      return {
        left: Math.max(0, scissor.x + scissor.width - VIEW_HELPER_DIM - VIEW_HELPER_MARGIN),
        bottom: Math.max(0, scissor.y + VIEW_HELPER_MARGIN),
      };
    }
    const w = canvas.clientWidth || 1;
    return {
      left: Math.max(0, w - VIEW_HELPER_DIM - VIEW_HELPER_MARGIN),
      bottom: VIEW_HELPER_MARGIN,
    };
  };

  const layoutHelper = () => {
    const { left, bottom } = resolveHelperCorner();
    helper.location = { top: null, left, right: 0, bottom };
    helper.center.copy(controls.target);
  };

  const onContextMenu = (e) => {
    e.preventDefault();
  };

  const onPointerDown = (e) => {
    canvasFocused = true;
    try {
      canvas.focus({ preventScroll: true });
    } catch {
      try { canvas.focus(); } catch { /* ignore */ }
    }
    layoutHelper();
    if (helper.handleClick(e)) {
      e.preventDefault();
      e.stopImmediatePropagation();
      return;
    }
    if (isBlocked()) return;

    // LMB while RMB held (or the reverse) → Level dual-button elevate.
    if (
      (e.button === 0 || e.button === 2)
      && bothPrimaryButtonsHeld(e.buttons)
      && !e.ctrlKey
      && !e.metaKey
    ) {
      startDualElevate(e);
      e.preventDefault();
      return;
    }

    if (e.button === 2 && !e.ctrlKey && !e.metaKey) {
      beginLookFromCamera();
      look.active = true;
      look.pointerId = e.pointerId;
      look.lastX = e.clientX;
      look.lastY = e.clientY;
      try {
        canvas.setPointerCapture(e.pointerId);
      } catch {
        /* ignore */
      }
      e.preventDefault();
    }
  };

  const onPointerMove = (e) => {
    if (isBlocked()) return;

    // LMB+RMB: strafe / up-down without turning (before freelook / Ctrl-orbit).
    if (dualElevate.active || bothPrimaryButtonsHeld(e.buttons)) {
      if (applyDualElevateMove(e)) return;
    }

    if (ctrlOrbit.held && !look.active) {
      if (!ctrlOrbit.primed) {
        ctrlOrbit.primed = true;
        ctrlOrbit.lastX = e.clientX;
        ctrlOrbit.lastY = e.clientY;
        return;
      }
      const dx = e.clientX - ctrlOrbit.lastX;
      const dy = e.clientY - ctrlOrbit.lastY;
      ctrlOrbit.lastX = e.clientX;
      ctrlOrbit.lastY = e.clientY;
      if (dx || dy) applyCtrlOrbit(dx, dy);
      return;
    }

    if (!look.active || e.pointerId !== look.pointerId) return;
    const dx = e.clientX - look.lastX;
    const dy = e.clientY - look.lastY;
    look.lastX = e.clientX;
    look.lastY = e.clientY;
    if (!dx && !dy) return;
    look.yaw -= dx * LOOK_SENS;
    look.pitch -= dy * LOOK_SENS;
    look.pitch = Math.max(-PITCH_LIMIT, Math.min(PITCH_LIMIT, look.pitch));
    applyLookRotation();
  };

  const endLook = (e) => {
    if (look.active && (e.pointerId == null || e.pointerId === look.pointerId)) {
      look.active = false;
      look.pointerId = null;
    }
  };

  const pointerStillOverCanvas = (e) => {
    const rect = canvas.getBoundingClientRect?.();
    if (!rect) return false;
    return (
      e.clientX >= rect.left
      && e.clientX <= rect.right
      && e.clientY >= rect.top
      && e.clientY <= rect.bottom
    );
  };

  const onPointerUp = (e) => {
    if (dualElevate.active && !bothPrimaryButtonsHeld(e.buttons)) {
      endDualElevate(dualElevate);
    }
    endLook(e);
    // Freelook/dual often ends after the cursor has already left the preview.
    if (!look.active && !dualElevate.active && !pointerStillOverCanvas(e)) {
      releaseCanvasFlyFocus();
    }
  };

  const onPointerCancel = (e) => {
    if (dualElevate.active) endDualElevate(dualElevate);
    endLook(e);
    releaseCanvasFlyFocus();
  };

  /** True while WASD free-fly is armed (A/S/D enter; W/Q/E only while flying or looking). */
  let flyMode = false;

  const isFlyMoving = () => (
    keys.has('KeyW') || keys.has('KeyA') || keys.has('KeyS') || keys.has('KeyD')
    || keys.has('KeyQ') || keys.has('KeyE')
  );

  const clearFlyKeys = () => {
    keys.clear();
    flyMode = false;
  };

  const releaseCanvasFlyFocus = () => {
    // Keep fly armed while pointer-capture freelook / dual-elevate is active.
    if (look.active || dualElevate.active) return;
    canvasFocused = false;
    clearFlyKeys();
  };

  const onKeyDown = (e) => {
    if (e.code === 'ControlLeft' || e.code === 'ControlRight') {
      ctrlOrbit.held = true;
      ctrlOrbit.primed = false;
    }
    if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') keys.add(e.code);
    if (!canvasFocused) return;
    // Hovering the preview used to leave canvasFocused true after the cursor
    // moved onto a panel — WASD then stole typing in Name / prompt fields.
    if (isPreviewTypingTarget(document.activeElement)) {
      releaseCanvasFlyFocus();
      return;
    }
    if (!FLY_KEYS.has(e.code)) return;
    // Match Level: alone, W is Move and E is Rotate — do not start fly on those taps.
    // W/Q/E drive the camera while already free-flying, holding RMB freelook, or LMB+RMB.
    if (
      (e.code === 'KeyW' || e.code === 'KeyQ' || e.code === 'KeyE')
      && !flyMode
      && !dualElevate.active
      && !look.active
    ) {
      return;
    }
    keys.add(e.code);
    e.preventDefault();
    if (e.code === 'KeyW' || e.code === 'KeyA' || e.code === 'KeyS' || e.code === 'KeyD') {
      flyMode = true;
    }
  };

  const onKeyUp = (e) => {
    if (e.code === 'ControlLeft' || e.code === 'ControlRight') {
      ctrlOrbit.held = false;
      ctrlOrbit.primed = false;
    }
    keys.delete(e.code);
    if (!isFlyMoving()) flyMode = false;
  };

  const onWindowBlur = () => {
    keys.clear();
    flyMode = false;
    ctrlOrbit.held = false;
    ctrlOrbit.primed = false;
    endDualElevate(dualElevate);
    look.active = false;
    look.pointerId = null;
    canvasFocused = false;
  };

  const onCanvasFocus = () => {
    canvasFocused = true;
  };

  const onCanvasBlur = () => {
    releaseCanvasFlyFocus();
  };

  const onCanvasPointerLeave = () => {
    releaseCanvasFlyFocus();
  };

  const update = (dt = 1 / 60) => {
    if (helper.animating) helper.update(dt || 1 / 60);

    // Level: WASD only while free-fly is armed (not on idle E = Rotate).
    if (!flyMode || !keys.size || isBlocked()) return;
    const liveSpeed = typeof getFlySpeed === 'function' ? Number(getFlySpeed()) : flySpeed;
    const baseSpeed = Number.isFinite(liveSpeed) && liveSpeed > 0 ? liveSpeed : flySpeed;
    const boost = (keys.has('ShiftLeft') || keys.has('ShiftRight'))
      ? (typeof getFlyBoost === 'function' ? Number(getFlyBoost()) : 1)
      : 1;
    const boostMul = Number.isFinite(boost) && boost > 0 ? boost : 1;
    const speed = baseSpeed * boostMul * Math.max(0, dt);
    // Match Level fly: W/S follow look (including pitch), not a flattened ground plane.
    camera.getWorldDirection(forward);
    forward.normalize();
    right.crossVectors(forward, worldUp).normalize();
    if (right.lengthSq() < 1e-8) {
      right.setFromMatrixColumn(camera.matrixWorld, 0).normalize();
    }

    move.set(0, 0, 0);
    if (keys.has('KeyW')) move.add(forward);
    if (keys.has('KeyS')) move.sub(forward);
    if (keys.has('KeyD')) move.add(right);
    if (keys.has('KeyA')) move.sub(right);
    if (keys.has('KeyE')) move.add(worldUp);
    if (keys.has('KeyQ')) move.sub(worldUp);
    if (move.lengthSq() < 1e-8) return;
    move.normalize().multiplyScalar(speed);
    camera.position.add(move);
    controls.target.add(move);
  };

  const renderOverlay = () => {
    layoutHelper();
    const { left, bottom } = resolveHelperCorner();
    const prevScissorTest = renderer.getScissorTest();
    const prevAutoClear = renderer.autoClear;
    const prevViewport = new THREE.Vector4();
    const prevScissor = new THREE.Vector4();
    renderer.getViewport(prevViewport);
    renderer.getScissor(prevScissor);
    renderer.setScissorTest(true);
    renderer.setScissor(left, bottom, VIEW_HELPER_DIM, VIEW_HELPER_DIM);
    renderer.setViewport(left, bottom, VIEW_HELPER_DIM, VIEW_HELPER_DIM);
    renderer.autoClear = false;
    helper.render(renderer);
    renderer.autoClear = prevAutoClear;
    renderer.setScissorTest(prevScissorTest);
    renderer.setViewport(prevViewport);
    renderer.setScissor(prevScissor);
  };

  const dispose = () => {
    canvas.removeEventListener('contextmenu', onContextMenu);
    canvas.removeEventListener('pointerdown', onPointerDown);
    canvas.removeEventListener('pointermove', onPointerMove);
    canvas.removeEventListener('pointerup', onPointerUp);
    canvas.removeEventListener('pointercancel', onPointerCancel);
    canvas.removeEventListener('pointerleave', onCanvasPointerLeave);
    canvas.removeEventListener('focus', onCanvasFocus);
    canvas.removeEventListener('blur', onCanvasBlur);
    window.removeEventListener('keydown', onKeyDown);
    window.removeEventListener('keyup', onKeyUp);
    window.removeEventListener('blur', onWindowBlur);
    keys.clear();
  };

  canvas.addEventListener('contextmenu', onContextMenu);
  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerup', onPointerUp);
  canvas.addEventListener('pointercancel', onPointerCancel);
  canvas.addEventListener('pointerleave', onCanvasPointerLeave);
  canvas.addEventListener('focus', onCanvasFocus);
  canvas.addEventListener('blur', onCanvasBlur);
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onWindowBlur);

  // Tab-focusable so WASD works after a click without stealing panel typing.
  if (!canvas.hasAttribute('tabindex')) canvas.tabIndex = 0;

  beginLookFromCamera();

  return { update, renderOverlay, dispose, helper };
}
