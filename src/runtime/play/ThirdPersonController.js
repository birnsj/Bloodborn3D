import * as THREE from 'three';
import { toEditorUnits, toMeters } from '../../core/units.js';
import { PlayInput, applyCapsuleLocomotion } from './playInput.js';

const _offset = new THREE.Vector3();
const _focusLocal = new THREE.Vector3();
const _focusWorld = new THREE.Vector3();
const _camWorld = new THREE.Vector3();
const _dir = new THREE.Vector3();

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
  }) {
    this.pawn = pawn;
    this.physics = physics;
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
    this.input = new PlayInput({ canvas, mouseSensitivity, invertY, getGamepads });
    this.yaw = 0;
    this.pitch = THREE.MathUtils.degToRad(-12);
    this.enabled = false;
    this._boomPos = new THREE.Vector3();
    this._boomInitialized = false;
    this._raycaster = new THREE.Raycaster();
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

  _desiredBoomLocal() {
    const length = toMeters(this.tp.boomLength);
    const height = toMeters(this.tp.boomHeight);
    const shoulder = toMeters(this.tp.shoulderOffset);
    _offset.set(shoulder, 0, length);
    _offset.applyAxisAngle(new THREE.Vector3(1, 0, 0), -this.pitch);
    _offset.applyAxisAngle(new THREE.Vector3(0, 1, 0), this.yaw);
    _offset.y += height;
    return _offset;
  }

  _syncCameraFromPhysics(dt) {
    const pos = this.physics.getPlayerPositionMeters();
    this.pawn.syncFromCapsule(pos);
    this.pawn.root.rotation.set(0, 0, 0);
    this.pawn.setBodyYaw(this.yaw);

    const desired = this._desiredBoomLocal().clone();
    if (this.tp.collision) {
      this._applyBoomCollision(desired);
    }

    const lag = Math.max(0, Number(this.tp.boomLag) || 0);
    if (!this._boomInitialized || lag <= 0) {
      this._boomPos.copy(desired);
      this._boomInitialized = true;
    } else {
      // Floor the rate so boomLag 100 is "very laggy" instead of frozen (t === 0).
      this._boomPos.lerp(desired, boomLagLerpAlpha(lag, dt));
    }

    this.pawn.slots.boom.position.copy(this._boomPos);
    this.pawn.camera.position.set(0, 0, 0);

    _focusLocal.set(0, toMeters(this.tp.boomHeight) * 0.45, 0);
    this.pawn.root.localToWorld(_focusWorld.copy(_focusLocal));
    this.pawn.camera.getWorldPosition(_camWorld);
    this.pawn.camera.up.set(0, 1, 0);
    this.pawn.camera.lookAt(_focusWorld);
  }

  _applyBoomCollision(desiredLocal) {
    const scene = this.pawn.scene;
    if (!scene) return;
    _focusLocal.set(0, toMeters(this.tp.boomHeight) * 0.45, 0);
    this.pawn.root.localToWorld(_focusWorld.copy(_focusLocal));
    this.pawn.root.localToWorld(_camWorld.copy(desiredLocal));
    _dir.subVectors(_camWorld, _focusWorld);
    const dist = _dir.length();
    if (dist < 1e-4) return;
    _dir.multiplyScalar(1 / dist);
    this._raycaster.set(_focusWorld, _dir);
    this._raycaster.far = dist;
    const hits = this._raycaster.intersectObjects(scene.children, true)
      .filter((h) => {
        let o = h.object;
        while (o) {
          if (o === this.pawn.root) return false;
          o = o.parent;
        }
        return h.distance > 0.05;
      });
    if (!hits.length) return;
    const hitDist = Math.max(0.2, hits[0].distance - 0.15);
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
