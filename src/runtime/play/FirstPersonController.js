import * as THREE from 'three';
import { toEditorUnits } from '../../core/units.js';
import { PlayInput, applyCapsuleLocomotion } from './playInput.js';

/**
 * First-person controller: possesses PlayerPawn, camera at eye socket.
 */
export class FirstPersonController {
  constructor({
    pawn,
    physics,
    canvas,
    eyeHeight = 160,
    capsuleHeight = null,
    moveSpeed = 450,
    fov = 60,
    mouseSensitivity = 0.002,
    invertY = false,
    getGamepads = null,
    input = null,
  }) {
    this.pawn = pawn;
    this.physics = physics;
    this.eyeHeight = eyeHeight;
    // Authored collision height (editor units); defaults to the eye height (legacy capsule).
    this.capsuleHeight = capsuleHeight != null && Number(capsuleHeight) > 0 ? Number(capsuleHeight) : eyeHeight;
    this.moveSpeed = moveSpeed;
    this.fov = fov;
    this.input = input || new PlayInput({ canvas, mouseSensitivity, invertY, getGamepads });
    this.yaw = 0;
    this.pitch = 0;
    this.lookYawDelta = 0;
    this.lookPitchDelta = 0;
    this._lookDelta = { yaw: 0, pitch: 0 };
    this.enabled = false;
  }

  get camera() {
    return this.pawn?.camera || null;
  }

  start({ yawDegrees = 0 } = {}) {
    this.yaw = THREE.MathUtils.degToRad(yawDegrees);
    this.pitch = 0;
    this.lookYawDelta = 0;
    this.lookPitchDelta = 0;
    this._lookDelta.yaw = 0;
    this._lookDelta.pitch = 0;
    this.enabled = true;
    this.pawn.setPerspectiveFov(this.fov);
    this.pawn.setFirstPersonEye(this.eyeHeight, this.capsuleHeight);
    this.input.start();
    this._syncCameraFromPhysics();
  }

  stop() {
    this.enabled = false;
    this.lookYawDelta = 0;
    this.lookPitchDelta = 0;
    this._lookDelta.yaw = 0;
    this._lookDelta.pitch = 0;
    this.input.stop();
  }

  getLookDelta() {
    return this._lookDelta;
  }

  setLookOptions(opts) {
    this.input.setLookOptions(opts);
  }

  _clampPitch() {
    const limit = Math.PI / 2 - 0.05;
    this.pitch = Math.max(-limit, Math.min(limit, this.pitch));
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
    this.lookYawDelta = look.x + lookYaw;
    this.lookPitchDelta = look.y + lookPitch;
    this._lookDelta.yaw = this.lookYawDelta;
    this._lookDelta.pitch = this.lookPitchDelta;
    this._clampPitch();

    const jumpQueued = this.input.consumeJump();
    applyCapsuleLocomotion(this.physics, { wish, speedMps, jumpQueued });
  }

  /** Public per-frame hook used by GameRuntime after the physics step. */
  syncCamera() {
    this._syncCameraFromPhysics();
  }

  _syncCameraFromPhysics() {
    const pos = this.physics.getPlayerPositionMeters();
    this.pawn.syncFromCapsule(pos);
    this.pawn.root.rotation.set(0, this.yaw, 0);
    this.pawn.setFirstPersonEye(this.eyeHeight, this.capsuleHeight);
    this.pawn.camera.rotation.set(this.pitch, 0, 0);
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
