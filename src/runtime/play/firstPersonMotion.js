/**
 * First-person procedural Gun Lag and Head Bob. Walk motion is a weapon clip, not part of this.
 * Offsets are rewritten from rest each frame. weaponAttach and clip nodes stay untouched.
 * adsWeight scales lag while aiming down sights.
 */
import * as THREE from 'three';
import { toMeters } from '../../core/units.js';
import { normalizeFirstPersonMotion } from '../../core/worldPlay.js';
import { WEAPON_MOTION_NAME } from './equippedWeaponVisuals.js';

const LOOK_DT_MIN = 1 / 240;
const MOVE_SPEED_FLOOR = 0.15;
/** Share of the authored lag amount reached per rad/s of turning. */
const LAG_SHIFT_GAIN = 0.5;
const LAG_TURN_GAIN = 0.4;
/** Evens out uneven mouse events between frames before they drive the spring. */
const LOOK_SMOOTHING = 30;

export function motionFollowAlpha(rate, dt) {
  const r = Math.max(0, Number(rate) || 0);
  if (r <= 0) return 1;
  return 1 - Math.exp(-r * Math.max(0, Number(dt) || 0));
}

function follow(current, target, rate, dt) {
  return current + (target - current) * motionFollowAlpha(rate, dt);
}

/** Damping ratio whose first swing past the target is `overshoot` times the starting offset. */
export function overshootDamping(overshoot) {
  if (!(overshoot > 0)) return 1;
  const l = Math.log(Math.min(overshoot, 0.99));
  return -l / Math.hypot(Math.PI, l);
}

/** Exact underdamped spring step, so the swing matches at any frame rate. */
function stepLag(axis, target, lag, dt) {
  if (!(lag.overshoot > 0)) {
    axis.x = follow(axis.x, target, lag.recovery, dt);
    axis.v = 0;
    return;
  }
  const zeta = overshootDamping(lag.overshoot);
  const omega = lag.recovery * 1.4;
  const decay = zeta * omega;
  const wd = omega * Math.sqrt(1 - zeta * zeta);
  const e = Math.exp(-decay * dt);
  const c = Math.cos(wd * dt);
  const s = Math.sin(wd * dt) / wd;
  const x0 = axis.x - target;
  const v0 = axis.v;
  axis.x = target + e * (x0 * c + (v0 + decay * x0) * s);
  axis.v = e * (v0 * c - (decay * v0 + omega * omega * x0) * s);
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
  const lagX = { x: 0, v: 0 };
  const lagY = { x: 0, v: 0 };
  const lagPitch = { x: 0, v: 0 };
  const lagYaw = { x: 0, v: 0 };
  let smoothYaw = 0;
  let smoothPitch = 0;
  let bobX = 0;
  let bobY = 0;
  let bobPhase = 0;
  let disposed = false;
  const walkMps = Math.max(MOVE_SPEED_FLOOR, toMeters(moveSpeedEditorUnits) || 4.5);

  function readSettings() {
    const raw = typeof getMotionSettings === 'function' ? getMotionSettings() : getMotionSettings;
    return normalizeFirstPersonMotion(raw);
  }

  function resetOffsets() {
    for (const axis of [lagX, lagY, lagPitch, lagYaw]) {
      axis.x = 0;
      axis.v = 0;
    }
    smoothYaw = 0;
    smoothPitch = 0;
    bobX = 0;
    bobY = 0;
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
      let yawRate = lookRate(look?.yaw, step);
      let pitchRate = lookRate(look?.pitch, step);
      const body = physics?.playerBody;
      const velocity = body?.linvel?.();
      const speed = velocity ? Math.hypot(velocity.x, velocity.z) : 0;
      const grounded = physics?.isPlayerGrounded ? physics.isPlayerGrounded() : true;
      const groundedMove = grounded ? Math.min(1.25, speed / walkMps) : 0;

      const lag = settings.gunLag;
      if (lag.enabled && weight > 0) {
        if (lag.overshoot > 0) {
          smoothYaw = follow(smoothYaw, yawRate, LOOK_SMOOTHING, step);
          smoothPitch = follow(smoothPitch, pitchRate, LOOK_SMOOTHING, step);
          yawRate = smoothYaw;
          pitchRate = smoothPitch;
        }
        const maxDisp = toMeters(lag.maxDisplacement);
        const maxRot = THREE.MathUtils.degToRad(lag.maxRotation);
        const turn = THREE.MathUtils.degToRad(lag.rotation) * LAG_TURN_GAIN;
        stepLag(lagX, clampAbs(-yawRate * toMeters(lag.horizontal) * LAG_SHIFT_GAIN, maxDisp) * weight, lag, step);
        stepLag(lagY, clampAbs(-pitchRate * toMeters(lag.vertical) * LAG_SHIFT_GAIN, maxDisp) * weight, lag, step);
        stepLag(lagYaw, clampAbs(-yawRate * turn, maxRot) * weight, lag, step);
        stepLag(lagPitch, clampAbs(-pitchRate * turn, maxRot) * weight, lag, step);
      } else {
        smoothYaw = 0;
        smoothPitch = 0;
        stepLag(lagX, 0, lag, step);
        stepLag(lagY, 0, lag, step);
        stepLag(lagYaw, 0, lag, step);
        stepLag(lagPitch, 0, lag, step);
      }

      const bob = settings.headBob;
      if (bob.enabled && groundedMove > 0) {
        bobPhase += step * bob.frequency * groundedMove * Math.PI * 2;
        const targetX = Math.sin(bobPhase) * toMeters(bob.horizontal) * groundedMove;
        const targetY = Math.sin(bobPhase * 2) * toMeters(bob.vertical) * groundedMove;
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
        motionNode.position.set(lagX.x, lagY.x, 0);
        motionNode.rotation.set(lagPitch.x, lagYaw.x, 0);
      }
    },
    getDebug() {
      return {
        lagX: lagX.x, lagY: lagY.x, lagPitch: lagPitch.x, lagYaw: lagYaw.x,
        bobX, bobY,
        bobPhase,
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
