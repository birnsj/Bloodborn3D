/**
 * First-person procedural Gun Lag, Gun Sway, and Head Bob.
 * Offsets are rewritten from rest each frame. weaponAttach and clip nodes stay untouched.
 * adsWeight is reserved for later ADS; this slice always uses 1.
 */
import * as THREE from 'three';
import { toMeters } from '../../core/units.js';
import { normalizeFirstPersonMotion } from '../../core/worldPlay.js';
import { WEAPON_MOTION_NAME } from './equippedWeaponVisuals.js';

const LOOK_DT_MIN = 1 / 240;
const MOVE_SPEED_FLOOR = 0.15;

export function motionFollowAlpha(rate, dt) {
  const r = Math.max(0, Number(rate) || 0);
  if (r <= 0) return 1;
  return 1 - Math.exp(-r * Math.max(0, Number(dt) || 0));
}

function follow(current, target, rate, dt) {
  return current + (target - current) * motionFollowAlpha(rate, dt);
}

function clampAbs(value, max) {
  const limit = Math.max(0, Number(max) || 0);
  if (value > limit) return limit;
  if (value < -limit) return -limit;
  return value;
}

function lookRate(delta, dt) {
  return (Number(delta) || 0) / Math.max(Number(dt) || 0, LOOK_DT_MIN);
}

/**
 * @param {{
 *   camera: THREE.Camera|null,
 *   physics: object|null,
 *   getLookDelta?: (() => { yaw: number, pitch: number })|null,
 *   getMotionSettings?: (() => object)|object|null,
 *   moveSpeedEditorUnits?: number,
 *   adsWeight?: number,
 * }} options
 */
export function createFirstPersonMotion({
  camera = null,
  physics = null,
  getLookDelta = null,
  getMotionSettings = null,
  moveSpeedEditorUnits = 450,
  adsWeight = 1,
} = {}) {
  let lagX = 0;
  let lagY = 0;
  let lagPitch = 0;
  let lagYaw = 0;
  let swayX = 0;
  let swayY = 0;
  let swayRoll = 0;
  let bobX = 0;
  let bobY = 0;
  let swayPhase = 0;
  let bobPhase = 0;
  let disposed = false;
  const walkMps = Math.max(MOVE_SPEED_FLOOR, toMeters(moveSpeedEditorUnits) || 4.5);

  function readSettings() {
    const raw = typeof getMotionSettings === 'function' ? getMotionSettings() : getMotionSettings;
    return normalizeFirstPersonMotion(raw);
  }

  function resetOffsets() {
    lagX = 0;
    lagY = 0;
    lagPitch = 0;
    lagYaw = 0;
    swayX = 0;
    swayY = 0;
    swayRoll = 0;
    bobX = 0;
    bobY = 0;
    swayPhase = 0;
    bobPhase = 0;
  }

  function restoreMotionNode(node) {
    if (!node) return;
    node.position.set(0, 0, 0);
    node.rotation.set(0, 0, 0);
  }

  return {
    adsWeight: Number.isFinite(Number(adsWeight)) ? Number(adsWeight) : 1,
    reset() {
      resetOffsets();
      restoreMotionNode(camera?.getObjectByName?.(WEAPON_MOTION_NAME));
    },
    update(dt) {
      if (disposed || !camera) return;
      const step = Math.max(0, Number(dt) || 0);
      const settings = readSettings();
      const weight = Math.max(0, Math.min(1, Number(this.adsWeight) || 0));
      const look = typeof getLookDelta === 'function' ? getLookDelta() : null;
      const yawRate = lookRate(look?.yaw, step);
      const pitchRate = lookRate(look?.pitch, step);
      const body = physics?.playerBody;
      const velocity = body?.linvel?.();
      const speed = velocity ? Math.hypot(velocity.x, velocity.z) : 0;
      const grounded = physics?.isPlayerGrounded ? physics.isPlayerGrounded() : true;
      const groundedMove = grounded ? Math.min(1.25, speed / walkMps) : 0;

      const lag = settings.gunLag;
      if (lag.enabled && weight > 0) {
        const maxDisp = toMeters(lag.maxDisplacement);
        const maxRot = THREE.MathUtils.degToRad(lag.maxRotation);
        const targetX = clampAbs(-yawRate * toMeters(lag.horizontal) * 0.08, maxDisp) * weight;
        const targetY = clampAbs(-pitchRate * toMeters(lag.vertical) * 0.08, maxDisp) * weight;
        const targetYaw = clampAbs(-yawRate * THREE.MathUtils.degToRad(lag.rotation) * 0.04, maxRot) * weight;
        const targetPitch = clampAbs(-pitchRate * THREE.MathUtils.degToRad(lag.rotation) * 0.04, maxRot) * weight;
        lagX = follow(lagX, targetX, lag.recovery, step);
        lagY = follow(lagY, targetY, lag.recovery, step);
        lagYaw = follow(lagYaw, targetYaw, lag.recovery, step);
        lagPitch = follow(lagPitch, targetPitch, lag.recovery, step);
      } else {
        lagX = follow(lagX, 0, lag.recovery, step);
        lagY = follow(lagY, 0, lag.recovery, step);
        lagYaw = follow(lagYaw, 0, lag.recovery, step);
        lagPitch = follow(lagPitch, 0, lag.recovery, step);
      }

      const sway = settings.gunSway;
      if (sway.enabled && weight > 0 && groundedMove > 0) {
        swayPhase += step * sway.frequency * groundedMove * Math.PI * 2;
        const targetX = Math.sin(swayPhase) * toMeters(sway.horizontal) * groundedMove * weight;
        const targetY = Math.sin(swayPhase * 2) * toMeters(sway.vertical) * groundedMove * weight;
        const targetRoll = Math.sin(swayPhase) * THREE.MathUtils.degToRad(sway.rotation) * groundedMove * weight;
        swayX = follow(swayX, targetX, sway.smoothing, step);
        swayY = follow(swayY, targetY, sway.smoothing, step);
        swayRoll = follow(swayRoll, targetRoll, sway.smoothing, step);
      } else {
        swayX = follow(swayX, 0, sway.smoothing, step);
        swayY = follow(swayY, 0, sway.smoothing, step);
        swayRoll = follow(swayRoll, 0, sway.smoothing, step);
      }

      const bob = settings.headBob;
      if (bob.enabled && weight > 0 && groundedMove > 0) {
        bobPhase += step * bob.frequency * groundedMove * Math.PI * 2;
        const targetX = Math.sin(bobPhase) * toMeters(bob.horizontal) * groundedMove * weight;
        const targetY = Math.sin(bobPhase * 2) * toMeters(bob.vertical) * groundedMove * weight;
        bobX = follow(bobX, targetX, bob.smoothing, step);
        bobY = follow(bobY, targetY, bob.smoothing, step);
      } else {
        bobX = follow(bobX, 0, bob.smoothing, step);
        bobY = follow(bobY, 0, bob.smoothing, step);
      }

      camera.position.x += bobX;
      camera.position.y += bobY;

      const motionNode = camera.getObjectByName(WEAPON_MOTION_NAME);
      if (motionNode) {
        motionNode.position.set(lagX + swayX, lagY + swayY, 0);
        motionNode.rotation.set(lagPitch, lagYaw, swayRoll);
      }
    },
    getDebug() {
      return {
        lagX, lagY, lagPitch, lagYaw,
        swayX, swayY, swayRoll,
        bobX, bobY,
        swayPhase, bobPhase,
      };
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      resetOffsets();
      restoreMotionNode(camera?.getObjectByName?.(WEAPON_MOTION_NAME));
    },
  };
}
