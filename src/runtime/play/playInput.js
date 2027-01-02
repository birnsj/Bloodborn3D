import * as THREE from 'three';
import {
  applyGamepadDeadzone,
  GAMEPAD_BUTTON_JUMP,
  GAMEPAD_LOOK_SPEED,
  pickActiveGamepad,
} from './playGamepad.js';
import { toMeters } from '../../core/units.js';

/**
 * Shared keyboard / pointer-lock / gamepad input for play controllers.
 */
export class PlayInput {
  constructor({
    canvas,
    mouseSensitivity = 0.002,
    invertY = false,
    getGamepads = null,
    pointerLock = true,
  }) {
    this.canvas = canvas;
    /** False leaves the mouse free: the cursor aims and a right-drag turns the camera. */
    this.pointerLock = pointerLock !== false;
    this.cursor = null;
    this._orbitDrag = false;
    this._canvasCursorStyle = '';
    this.mouseSensitivity = mouseSensitivity;
    this.invertY = Boolean(invertY);
    this._getGamepads = typeof getGamepads === 'function'
      ? getGamepads
      : () => (typeof navigator !== 'undefined' && navigator.getGamepads
        ? navigator.getGamepads()
        : []);

    this.keys = new Set();
    this.jumpQueued = false;
    this.reloadQueued = false;
    this.holsterQueued = false;
    this.aimHeld = false;
    this.lookScale = 1;
    this._gamepadJumpHeld = false;
    this._lookDeltaX = 0;
    this._lookDeltaY = 0;

    this._onKeyDown = this._onKeyDown.bind(this);
    this._onKeyUp = this._onKeyUp.bind(this);
    this._onMouseMove = this._onMouseMove.bind(this);
    this._onPointerLockChange = this._onPointerLockChange.bind(this);
    this._onClick = this._onClick.bind(this);
    this._onAimDown = this._onAimDown.bind(this);
    this._onAimUp = this._onAimUp.bind(this);
    this._onContextMenu = this._onContextMenu.bind(this);
    this._onCursorPointer = this._onCursorPointer.bind(this);
    this._releaseHeld = this._releaseHeld.bind(this);
    this._onVisibilityChange = this._onVisibilityChange.bind(this);
  }

  /** Drop held keys and queued actions without removing listeners. */
  clearHeld() {
    this.keys.clear();
    this.jumpQueued = false;
    this.reloadQueued = false;
    this.holsterQueued = false;
    this.aimHeld = false;
    this.lookScale = 1;
    this._gamepadJumpHeld = false;
    this._lookDeltaX = 0;
    this._lookDeltaY = 0;
    this._orbitDrag = false;
  }

  start() {
    this.clearHeld();
    this.cursor = null;
    if (typeof window !== 'undefined') {
      window.addEventListener('keydown', this._onKeyDown);
      window.addEventListener('keyup', this._onKeyUp);
      window.addEventListener('blur', this._releaseHeld);
    }
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', this._onVisibilityChange);
      document.addEventListener('pointerlockchange', this._onPointerLockChange);
      // Mouse events, unlike pointer events, report a second button pressed while another is held.
      document.addEventListener('mousedown', this._onAimDown, true);
      document.addEventListener('mouseup', this._onAimUp, true);
      document.addEventListener('contextmenu', this._onContextMenu, true);
    }
    if (this.pointerLock) {
      this.canvas?.addEventListener?.('click', this._onClick);
      return;
    }
    // Pointer events keep arriving after the fire handler cancels a press; mouse events do not.
    if (typeof document !== 'undefined') {
      document.addEventListener('pointerdown', this._onCursorPointer, true);
      document.addEventListener('pointermove', this._onCursorPointer, true);
      document.addEventListener('pointerup', this._onCursorPointer, true);
    }
    if (this.canvas?.style) {
      this._canvasCursorStyle = this.canvas.style.cursor;
      this.canvas.style.cursor = 'crosshair';
    }
  }

  stop() {
    this.keys.clear();
    this.jumpQueued = false;
    this.reloadQueued = false;
    this.holsterQueued = false;
    this.aimHeld = false;
    this._gamepadJumpHeld = false;
    if (typeof window !== 'undefined') {
      window.removeEventListener('keydown', this._onKeyDown);
      window.removeEventListener('keyup', this._onKeyUp);
      window.removeEventListener('blur', this._releaseHeld);
    }
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this._onVisibilityChange);
      document.removeEventListener('pointerlockchange', this._onPointerLockChange);
      document.removeEventListener('mousedown', this._onAimDown, true);
      document.removeEventListener('mouseup', this._onAimUp, true);
      document.removeEventListener('contextmenu', this._onContextMenu, true);
      document.removeEventListener('mousemove', this._onMouseMove);
      document.removeEventListener('pointerdown', this._onCursorPointer, true);
      document.removeEventListener('pointermove', this._onCursorPointer, true);
      document.removeEventListener('pointerup', this._onCursorPointer, true);
      if (document.pointerLockElement === this.canvas) {
        document.exitPointerLock?.();
      }
    }
    this.canvas?.removeEventListener?.('click', this._onClick);
    if (!this.pointerLock && this.canvas?.style) {
      this.canvas.style.cursor = this._canvasCursorStyle;
    }
    this._orbitDrag = false;
  }

  /** Mouse position over the canvas in -1..1 device coordinates, or null before it moves there. */
  getCursorNdc() {
    return this.cursor;
  }

  _onCursorPointer(e) {
    const onCanvas = e.target === this.canvas;
    if (!(e.buttons & 2)) this._orbitDrag = false;
    else if (e.button === 2 && onCanvas) this._orbitDrag = true;
    if (this._orbitDrag && e.type === 'pointermove') {
      this._lookDeltaX -= (e.movementX || 0) * this.mouseSensitivity * this.lookScale;
    }
    if (!onCanvas && !this._orbitDrag) return;
    // A focused toolbar or HUD button would otherwise take the next Space (jump).
    if (e.type === 'pointerdown') globalThis.document?.activeElement?.blur?.();
    const rect = this.canvas?.getBoundingClientRect?.();
    if (!rect?.width || !rect?.height) return;
    this.cursor = {
      x: ((e.clientX - rect.left) / rect.width) * 2 - 1,
      y: 1 - ((e.clientY - rect.top) / rect.height) * 2,
    };
  }

  setLookOptions({ mouseSensitivity, invertY } = {}) {
    if (mouseSensitivity != null && Number.isFinite(mouseSensitivity)) {
      this.mouseSensitivity = mouseSensitivity;
    }
    if (invertY != null) this.invertY = Boolean(invertY);
  }

  /** Consume accumulated mouse look since last call. */
  consumeLookDelta() {
    const x = this._lookDeltaX;
    const y = this._lookDeltaY;
    this._lookDeltaX = 0;
    this._lookDeltaY = 0;
    return { x, y };
  }

  consumeJump() {
    const j = this.jumpQueued;
    this.jumpQueued = false;
    return j;
  }

  consumeReload() {
    const queued = this.reloadQueued;
    this.reloadQueued = false;
    return queued;
  }

  consumeHolsterToggle() {
    const queued = this.holsterQueued;
    this.holsterQueued = false;
    return queued;
  }

  _onClick() {
    if (document.pointerLockElement !== this.canvas) {
      this.canvas.requestPointerLock();
    }
  }

  _onPointerLockChange() {
    if (document.pointerLockElement === this.canvas) {
      document.addEventListener('mousemove', this._onMouseMove);
    } else {
      this._releaseHeld();
      document.removeEventListener('mousemove', this._onMouseMove);
    }
  }

  /** The matching keyup never arrives once the window or mouse capture is gone. */
  _releaseHeld() {
    // The gamepad is polled, not event-driven: keep its edge state so a held button does not re-fire.
    const padJumpHeld = this._gamepadJumpHeld;
    this.clearHeld();
    this._gamepadJumpHeld = padJumpHeld;
  }

  _onVisibilityChange() {
    if (document.visibilityState === 'hidden') this._releaseHeld();
  }

  isAimHeld() {
    return this.aimHeld;
  }

  _onAimDown(e) {
    if (e.button === 2 && document.pointerLockElement === this.canvas) this.aimHeld = true;
  }

  _onAimUp(e) {
    if (e.button === 2) this.aimHeld = false;
  }

  _onContextMenu(e) {
    const ours = this.pointerLock ? document.pointerLockElement === this.canvas : e.target === this.canvas;
    if (ours) e.preventDefault();
  }

  _onMouseMove(e) {
    const ySign = this.invertY ? -1 : 1;
    const scale = this.mouseSensitivity * this.lookScale;
    this._lookDeltaX -= e.movementX * scale;
    this._lookDeltaY -= e.movementY * scale * ySign;
  }

  _onKeyDown(e) {
    if (e.code === 'Space' && !this.keys.has('Space') && !e.repeat) {
      this.jumpQueued = true;
    }
    if (!e.repeat && !isTypingTarget(e.target)) {
      if (e.code === 'KeyR') this.reloadQueued = true;
      if (e.code === 'KeyH') this.holsterQueued = true;
    }
    this.keys.add(e.code);
  }

  _onKeyUp(e) {
    this.keys.delete(e.code);
  }

  /**
   * Build wish velocity (m/s) on XZ from keys + gamepad; apply look from stick.
   * @returns {{ wish: THREE.Vector3, lookYaw: number, lookPitch: number }}
   */
  sampleMovement(dt, yaw, {
    moveSpeedEditorUnits,
    applyLookFromStick = true,
  }) {
    const forward = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));
    const right = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
    const wish = new THREE.Vector3();
    if (this.keys.has('KeyW')) wish.add(forward);
    if (this.keys.has('KeyS')) wish.sub(forward);
    if (this.keys.has('KeyD')) wish.add(right);
    if (this.keys.has('KeyA')) wish.sub(right);

    let lookYaw = 0;
    let lookPitch = 0;

    const pad = pickActiveGamepad(this._getGamepads());
    if (pad) {
      const axes = pad.axes || [];
      const [lx, ly] = applyGamepadDeadzone(axes[0], axes[1]);
      if (lx !== 0 || ly !== 0) {
        wish.addScaledVector(forward, -ly);
        wish.addScaledVector(right, lx);
      }
      if (applyLookFromStick) {
        const [rx, ry] = applyGamepadDeadzone(axes[2], axes[3]);
        if (rx !== 0 || ry !== 0) {
          const sensScale = (Number(this.mouseSensitivity) || 0.002) / 0.002;
          const rate = GAMEPAD_LOOK_SPEED * sensScale * Math.max(0, Number(dt) || 0);
          const ySign = this.invertY ? -1 : 1;
          lookYaw -= rx * rate;
          lookPitch -= ry * rate * ySign;
        }
      }
      const jumpDown = Boolean(pad.buttons?.[GAMEPAD_BUTTON_JUMP]?.pressed);
      if (jumpDown && !this._gamepadJumpHeld) this.jumpQueued = true;
      this._gamepadJumpHeld = jumpDown;
    } else {
      this._gamepadJumpHeld = false;
    }

    const speedMps = toMeters(moveSpeedEditorUnits);
    if (wish.lengthSq() > 0) wish.normalize().multiplyScalar(speedMps);

    return { wish, lookYaw, lookPitch, speedMps };
  }
}

function isTypingTarget(el) {
  if (!el || typeof el !== 'object') return false;
  const tag = String(el.tagName || '').toLowerCase();
  if (tag === 'input' || tag === 'textarea' || tag === 'select') return true;
  return Boolean(el.isContentEditable);
}

/**
 * Apply jump / stair assist and set player velocity.
 */
export function applyCapsuleLocomotion(physics, {
  wish,
  speedMps,
  jumpQueued,
}) {
  if (!physics?.playerBody) return;
  const grounded = physics.isPlayerGrounded();
  const current = physics.playerBody.linvel();
  let vy = current.y;

  if (jumpQueued && grounded) {
    vy = 4.5;
  } else if (
    grounded
    && wish.lengthSq() > 0
    && current.y > -0.4
    && current.y < 0.08
  ) {
    const horiz = Math.hypot(current.x, current.z);
    if (horiz < speedMps * 0.4 && physics.canStairAssist(wish.x, wish.z)) {
      vy = Math.max(vy, 2.35);
    }
  }

  physics.setPlayerVelocity(wish.x, vy, wish.z);
}
