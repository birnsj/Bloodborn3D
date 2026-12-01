import * as THREE from 'three';
import { toMeters, toEditorUnits } from '../core/units.js';
import {
  applyGamepadDeadzone,
  GAMEPAD_BUTTON_JUMP,
  GAMEPAD_DEADZONE,
  GAMEPAD_LOOK_SPEED,
  pickActiveGamepad,
} from './play/playGamepad.js';

export {
  applyGamepadDeadzone,
  GAMEPAD_BUTTON_JUMP,
  GAMEPAD_DEADZONE,
  GAMEPAD_LOOK_SPEED,
  pickActiveGamepad,
};

/**
 * Legacy first-person controller (direct camera, no pawn hierarchy).
 * Play mode uses createPlayController() → FirstPersonController + PlayerPawn.
 * Kept for unit tests that construct a bare camera + physics body.
 */
export class PlayerController {
  constructor({
    camera,
    physics,
    canvas,
    eyeHeight = 160,
    moveSpeed = 450,
    mouseSensitivity = 0.002,
    invertY = false,
    getGamepads = null,
  }) {
    this.camera = camera;
    this.physics = physics;
    this.canvas = canvas;
    this.eyeHeight = eyeHeight;
    this.moveSpeed = moveSpeed;
    this.mouseSensitivity = mouseSensitivity;
    this.invertY = Boolean(invertY);
    this._getGamepads = typeof getGamepads === 'function'
      ? getGamepads
      : () => (typeof navigator !== 'undefined' && navigator.getGamepads
        ? navigator.getGamepads()
        : []);

    this.yaw = 0;
    this.pitch = 0;
    this.enabled = false;
    this._keys = new Set();
    this._jumpQueued = false;
    this._gamepadJumpHeld = false;
    this._onKeyDown = this._onKeyDown.bind(this);
    this._onKeyUp = this._onKeyUp.bind(this);
    this._onMouseMove = this._onMouseMove.bind(this);
    this._onPointerLockChange = this._onPointerLockChange.bind(this);
    this._onClick = this._onClick.bind(this);
  }

  start({ position, yawDegrees = 0 }) {
    this.yaw = THREE.MathUtils.degToRad(yawDegrees);
    this.pitch = 0;
    this.enabled = true;
    this._keys.clear();
    this._jumpQueued = false;
    this._gamepadJumpHeld = false;

    window.addEventListener('keydown', this._onKeyDown);
    window.addEventListener('keyup', this._onKeyUp);
    document.addEventListener('pointerlockchange', this._onPointerLockChange);
    this.canvas.addEventListener('click', this._onClick);

    void position;
    this._syncCameraFromPhysics();
  }

  stop() {
    this.enabled = false;
    this._keys.clear();
    this._jumpQueued = false;
    this._gamepadJumpHeld = false;
    window.removeEventListener('keydown', this._onKeyDown);
    window.removeEventListener('keyup', this._onKeyUp);
    document.removeEventListener('pointerlockchange', this._onPointerLockChange);
    this.canvas.removeEventListener('click', this._onClick);
    document.removeEventListener('mousemove', this._onMouseMove);
    if (document.pointerLockElement === this.canvas) {
      document.exitPointerLock();
    }
  }

  _onClick() {
    if (this.enabled && document.pointerLockElement !== this.canvas) {
      this.canvas.requestPointerLock();
    }
  }

  _onPointerLockChange() {
    if (document.pointerLockElement === this.canvas) {
      document.addEventListener('mousemove', this._onMouseMove);
    } else {
      document.removeEventListener('mousemove', this._onMouseMove);
    }
  }

  _onMouseMove(e) {
    if (!this.enabled) return;
    const ySign = this.invertY ? -1 : 1;
    this.yaw -= e.movementX * this.mouseSensitivity;
    this.pitch -= e.movementY * this.mouseSensitivity * ySign;
    this._clampPitch();
  }

  setLookOptions({ mouseSensitivity, invertY } = {}) {
    if (mouseSensitivity != null && Number.isFinite(mouseSensitivity)) {
      this.mouseSensitivity = mouseSensitivity;
    }
    if (invertY != null) this.invertY = Boolean(invertY);
  }

  _clampPitch() {
    const limit = Math.PI / 2 - 0.05;
    this.pitch = Math.max(-limit, Math.min(limit, this.pitch));
  }

  _onKeyDown(e) {
    if (e.code === 'Space' && !this._keys.has('Space') && !e.repeat) {
      this._jumpQueued = true;
    }
    this._keys.add(e.code);
  }

  _onKeyUp(e) {
    this._keys.delete(e.code);
  }

  _applyGamepad(dt, wish, forward, right) {
    const pad = pickActiveGamepad(this._getGamepads());
    if (!pad) {
      this._gamepadJumpHeld = false;
      return;
    }

    const axes = pad.axes || [];
    const [lx, ly] = applyGamepadDeadzone(axes[0], axes[1]);
    if (lx !== 0 || ly !== 0) {
      wish.addScaledVector(forward, -ly);
      wish.addScaledVector(right, lx);
    }

    const [rx, ry] = applyGamepadDeadzone(axes[2], axes[3]);
    if (rx !== 0 || ry !== 0) {
      const sensScale = (Number(this.mouseSensitivity) || 0.002) / 0.002;
      const rate = GAMEPAD_LOOK_SPEED * sensScale * Math.max(0, Number(dt) || 0);
      const ySign = this.invertY ? -1 : 1;
      this.yaw -= rx * rate;
      this.pitch -= ry * rate * ySign;
      this._clampPitch();
    }

    const jumpDown = Boolean(pad.buttons?.[GAMEPAD_BUTTON_JUMP]?.pressed);
    if (jumpDown && !this._gamepadJumpHeld) {
      this._jumpQueued = true;
    }
    this._gamepadJumpHeld = jumpDown;
  }

  update(dt = 1 / 60) {
    if (!this.enabled || !this.physics.playerBody) return;

    const forward = new THREE.Vector3(
      -Math.sin(this.yaw),
      0,
      -Math.cos(this.yaw),
    );
    const right = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));

    const wish = new THREE.Vector3();
    if (this._keys.has('KeyW')) wish.add(forward);
    if (this._keys.has('KeyS')) wish.sub(forward);
    if (this._keys.has('KeyD')) wish.add(right);
    if (this._keys.has('KeyA')) wish.sub(right);

    this._applyGamepad(dt, wish, forward, right);

    const speedMps = toMeters(this.moveSpeed);
    if (wish.lengthSq() > 0) {
      wish.normalize().multiplyScalar(speedMps);
    }

    const grounded = this.physics.isPlayerGrounded();
    const current = this.physics.playerBody.linvel();
    let vy = current.y;

    const wantsJump = this._jumpQueued;
    this._jumpQueued = false;
    if (wantsJump && grounded) {
      vy = 4.5;
    } else if (
      grounded
      && wish.lengthSq() > 0
      && current.y > -0.4
      && current.y < 0.08
    ) {
      const horiz = Math.hypot(current.x, current.z);
      if (horiz < speedMps * 0.4 && this.physics.canStairAssist(wish.x, wish.z)) {
        vy = Math.max(vy, 2.35);
      }
    }

    this.physics.setPlayerVelocity(wish.x, vy, wish.z);
    this._syncCameraFromPhysics();
  }

  /** Public per-frame hook used by GameRuntime after the physics step. */
  syncCamera() {
    this._syncCameraFromPhysics();
  }

  _syncCameraFromPhysics() {
    const pos = this.physics.getPlayerPositionMeters();
    if (!pos) return;
    const eyeOffset = toMeters(this.eyeHeight) * 0.5;
    this.camera.position.set(pos.x, pos.y + eyeOffset, pos.z);
    this.camera.rotation.order = 'YXZ';
    this.camera.rotation.set(this.pitch, this.yaw, 0);
  }

  getCameraPositionEditorUnits() {
    return {
      x: toEditorUnits(this.camera.position.x),
      y: toEditorUnits(this.camera.position.y),
      z: toEditorUnits(this.camera.position.z),
    };
  }
}
