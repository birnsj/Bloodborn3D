import * as THREE from 'three';
import { toEditorUnits, toMeters } from '../../core/units.js';
import { PlayInput, applyCapsuleLocomotion } from './playInput.js';

const _offset = new THREE.Vector3();
const _focusLocal = new THREE.Vector3();
const _focusWorld = new THREE.Vector3();
const _camWorld = new THREE.Vector3();
const _dir = new THREE.Vector3();
const _AXIS_X = new THREE.Vector3(1, 0, 0);
const _AXIS_Y = new THREE.Vector3(0, 1, 0);

/**
 * Exponential boom follow alpha for a 0–100 lag slider.
 * Lag 0 snaps; lag 100 still moves (never freezes).
 */
export function boomLagLerpAlpha(lag, dt) {
  const clamped = Math.max(0, Math.min(100, Number(lag) || 0));
  if (clamped <= 0) return 1;
  const rate = Math.max(0.05, (100 - clamped) / 15);
  return 1 - Math.exp(-rate * Math.max(0, Number(dt) || 0));
}

/**
 * Third-person controller: possesses PlayerPawn with spring-arm boom → camera.
 */
export class ThirdPersonController {
  constructor({
    pawn,
    physics,
    canvas,
    moveSpeed = 450,
    mouseSensitivity = 0.002,
    invertY = false,
    getGamepads = null,
    thirdPerson = {},
    input = null,
  }) {
    this.pawn = pawn;
    this.physics = physics;
    /** Shots go from the character toward the crosshair (playAim.js). */
    this.aimMode = 'crosshair';
    this.moveSpeed = moveSpeed;
    this.tp = {
      boomLength: 350,
      boomHeight: 120,
      shoulderOffset: 40,
      boomLag: 0,
      pitchMin: -40,
      pitchMax: 60,
      fov: 60,
      collision: true,
      ...thirdPerson,
    };
    this.input = input || new PlayInput({ canvas, mouseSensitivity, invertY, getGamepads });
    this.yaw = 0;
    this.pitch = THREE.MathUtils.degToRad(-12);
    this.enabled = false;
    this._boomPos = new THREE.Vector3();
    this._boomInitialized = false;
  }

  get camera() {
    return this.pawn?.camera || null;
  }

  start({ yawDegrees = 0 } = {}) {
    this.yaw = THREE.MathUtils.degToRad(yawDegrees);
    this.pitch = THREE.MathUtils.degToRad(-12);
    this.enabled = true;
    this._boomInitialized = false;
    this.pawn.setPerspectiveFov(this.tp.fov);
    this.pawn.setThirdPersonCameraAtBoom();
    this.input.start();
    this._syncCameraFromPhysics(1 / 60);
  }

  stop() {
    this.enabled = false;
    this.input.stop();
  }

  setLookOptions(opts) {
    this.input.setLookOptions(opts);
  }

  _clampPitch() {
    const min = THREE.MathUtils.degToRad(this.tp.pitchMin);
    const max = THREE.MathUtils.degToRad(this.tp.pitchMax);
    this.pitch = Math.max(min, Math.min(max, this.pitch));
  }

  update(dt = 1 / 60) {
    if (!this.enabled || !this.physics.playerBody) return;

    const look = this.input.consumeLookDelta();
    this.yaw += look.x;
    this.pitch += look.y;

    const { wish, lookYaw, lookPitch, speedMps } = this.input.sampleMovement(dt, this.yaw, {
      moveSpeedEditorUnits: this.moveSpeed,
    });
    this.yaw += lookYaw;
    this.pitch += lookPitch;
    this._clampPitch();

    const jumpQueued = this.input.consumeJump();
    applyCapsuleLocomotion(this.physics, { wish, speedMps, jumpQueued });
  }

  /** Point beside the head that the camera looks at, so the character sits off the crosshair. */
  _focusAt(shoulder) {
    return _focusLocal.set(
      shoulder * Math.cos(this.yaw),
      toMeters(this.tp.boomHeight) * 0.45,
      -shoulder * Math.sin(this.yaw),
    );
  }

  /** Shoulder offset in meters, shortened beside a wall so the view cannot look through it. */
  _shoulderMeters() {
    const shoulder = toMeters(this.tp.shoulderOffset);
    if (!this.tp.collision || !shoulder) return shoulder;
    this.pawn.root.localToWorld(_focusWorld.copy(this._focusAt(0)));
    _dir.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw)).multiplyScalar(Math.sign(shoulder));
    const reach = Math.abs(shoulder);
    const hit = this.physics.castRayDistance?.(_focusWorld, _dir, reach + 0.15);
    if (hit == null) return shoulder;
    return Math.sign(shoulder) * Math.max(0, Math.min(reach, hit - 0.15));
  }

  _desiredBoomLocal(shoulder) {
    const length = toMeters(this.tp.boomLength);
    const height = toMeters(this.tp.boomHeight);
    _offset.set(shoulder, 0, length);
    _offset.applyAxisAngle(_AXIS_X, -this.pitch);
    _offset.applyAxisAngle(_AXIS_Y, this.yaw);
    _offset.y += height;
    return _offset;
  }

  /** Public per-frame hook used by GameRuntime after the physics step. */
  syncCamera(dt) {
    this._syncCameraFromPhysics(dt);
  }

  _syncCameraFromPhysics(dt) {
    const pos = this.physics.getPlayerPositionMeters();
    this.pawn.syncFromCapsule(pos);
    this.pawn.root.rotation.set(0, 0, 0);
    this.pawn.setBodyYaw(this.yaw);

    const shoulder = this._shoulderMeters();
    const desired = this._desiredBoomLocal(shoulder);
    if (this.tp.collision) {
      this._applyBoomCollision(desired, shoulder);
    }

    const lag = Math.max(0, Number(this.tp.boomLag) || 0);
    if (!this._boomInitialized || lag <= 0) {
      this._boomPos.copy(desired);
      this._boomInitialized = true;
    } else {
      // Floor the rate so boomLag 100 is "very laggy" instead of frozen (t === 0).
      this._boomPos.lerp(desired, boomLagLerpAlpha(lag, dt));
    }

    const { boom: boomOff, camera: camOff } = this.pawn.authoredOffsets;
    this.pawn.slots.boom.position.copy(this._boomPos).add(boomOff);
    this.pawn.camera.position.set(camOff.x, camOff.y, camOff.z);

    this.pawn.root.localToWorld(_focusWorld.copy(this._focusAt(shoulder)));
    this.pawn.camera.getWorldPosition(_camWorld);
    this.pawn.camera.up.set(0, 1, 0);
    this.pawn.camera.lookAt(_focusWorld);
  }

  _applyBoomCollision(desiredLocal, shoulder) {
    this.pawn.root.localToWorld(_focusWorld.copy(this._focusAt(shoulder)));
    this.pawn.root.localToWorld(_camWorld.copy(desiredLocal));
    _dir.subVectors(_camWorld, _focusWorld);
    const dist = _dir.length();
    if (dist < 1e-4) return;
    _dir.multiplyScalar(1 / dist);

    // Physics colliders only: the same solids the player collides with, so gizmos, helper
    // meshes and decorative/invisible visuals can no longer pull the camera in.
    const hit = this.physics.castRayDistance?.(_focusWorld, _dir, dist);
    if (hit == null || hit <= 0.05) return;

    const hitDist = Math.max(0.2, hit - 0.15);
    _camWorld.copy(_focusWorld).addScaledVector(_dir, hitDist);
    this.pawn.root.worldToLocal(desiredLocal.copy(_camWorld));
  }

  getCameraPositionEditorUnits() {
    const c = this.camera;
    if (!c) return { x: 0, y: 0, z: 0 };
    const p = new THREE.Vector3();
    c.getWorldPosition(p);
    return {
      x: toEditorUnits(p.x),
      y: toEditorUnits(p.y),
      z: toEditorUnits(p.z),
    };
  }
}
