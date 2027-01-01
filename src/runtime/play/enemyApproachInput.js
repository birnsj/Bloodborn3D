import * as THREE from 'three';
import { toMeters } from '../../core/units.js';

/** Stop this far from the player (meters). Capsule radii plus a short gap. */
export const ENEMY_APPROACH_STOP_METERS = 1.8;

/** Play yaw whose forward (−sin, −cos) points from `from` toward `to`. */
export function yawTowardPoint(from, to) {
  const dx = (Number(to?.x) || 0) - (Number(from?.x) || 0);
  const dz = (Number(to?.z) || 0) - (Number(from?.z) || 0);
  if (Math.hypot(dx, dz) < 1e-6) return 0;
  return Math.atan2(-dx, -dz);
}

function wrapAngle(radians) {
  let a = Number(radians) || 0;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

/**
 * AI stand-in for PlayInput. Controllers consume the same look / move / jump surface.
 * It never listens to the canvas, keyboard, pointer lock, or gamepad.
 */
export class EnemyApproachInput {
  constructor() {
    this.keys = new Set();
    this.jumpQueued = false;
    this.reloadQueued = false;
    this.holsterQueued = false;
    this.aimHeld = false;
    this.lookScale = 1;
    this._lookDeltaX = 0;
    this._lookDeltaY = 0;
    this._desiredYaw = 0;
    this._forward = false;
    this._turnRate = 6;
    this.speedMultiplier = 1;
  }

  start() {
    this.keys.clear();
    this.jumpQueued = false;
    this._lookDeltaX = 0;
    this._lookDeltaY = 0;
    this._forward = false;
  }

  stop() {
    this.keys.clear();
    this.jumpQueued = false;
    this._forward = false;
  }

  setLookOptions() {}

  /**
   * Face the player and walk forward until the stop distance.
   * `from` / `to` are meter-space capsule centers.
   */
  aimAt({
    from,
    to,
    currentYaw = 0,
    stopDistance = ENEMY_APPROACH_STOP_METERS,
    detectionRange = Infinity,
  } = {}) {
    const dx = (Number(to?.x) || 0) - (Number(from?.x) || 0);
    const dz = (Number(to?.z) || 0) - (Number(from?.z) || 0);
    const dist = Math.hypot(dx, dz);
    this._desiredYaw = dist > 1e-6 ? yawTowardPoint(from, to) : currentYaw;
    const inRange = !(Number.isFinite(detectionRange) && dist > detectionRange);
    this._forward = inRange && dist > stopDistance;
    const turn = wrapAngle(this._desiredYaw - currentYaw);
    const maxTurn = this._turnRate * (1 / 60);
    const applied = Math.max(-Math.abs(maxTurn) * 4, Math.min(Math.abs(maxTurn) * 4, turn));
    this._lookDeltaX = applied;
    this._lookDeltaY = 0;
    if (this._forward) this.keys.add('KeyW');
    else this.keys.delete('KeyW');
  }

  consumeLookDelta() {
    const x = this._lookDeltaX;
    const y = this._lookDeltaY;
    this._lookDeltaX = 0;
    this._lookDeltaY = 0;
    return { x, y };
  }

  consumeJump() {
    this.jumpQueued = false;
    return false;
  }

  consumeReload() {
    return false;
  }

  consumeHolsterToggle() {
    return false;
  }

  isAimHeld() {
    return false;
  }

  sampleMovement(dt, yaw, {
    moveSpeedEditorUnits,
  }) {
    const forward = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));
    const wish = new THREE.Vector3();
    if (this.keys.has('KeyW')) wish.add(forward);
    const speedMps = toMeters(moveSpeedEditorUnits) * Math.max(0, Number(this.speedMultiplier) || 0);
    if (wish.lengthSq() > 0) wish.normalize().multiplyScalar(speedMps);
    return { wish, lookYaw: 0, lookPitch: 0, speedMps };
  }
}
