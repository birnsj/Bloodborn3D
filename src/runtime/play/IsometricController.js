import * as THREE from 'three';
import { toEditorUnits, toMeters } from '../../core/units.js';
import { PlayInput, applyCapsuleLocomotion } from './playInput.js';

const _offset = new THREE.Vector3();
const _focusLocal = new THREE.Vector3();
const _focusWorld = new THREE.Vector3();
const _AXIS_X = new THREE.Vector3(1, 0, 0);
const _AXIS_Y = new THREE.Vector3(0, 1, 0);

/**
 * Isometric / high-angle controller: possesses PlayerPawn with elevated boom.
 */
export class IsometricController {
  constructor({
    pawn,
    physics,
    canvas,
    moveSpeed = 450,
    mouseSensitivity = 0.002,
    invertY = false,
    getGamepads = null,
    isometric = {},
    aspect = 1,
    input = null,
  }) {
    this.pawn = pawn;
    this.physics = physics;
    /** The mouse cursor aims; the character faces it (playAim.js). */
    this.aimMode = 'cursor';
    this.facingYaw = null;
    this.moveSpeed = moveSpeed;
    this.aspect = aspect;
    this.iso = {
      distance: 1200,
      pitchDegrees: 45,
      yawDegrees: 45,
      orthographic: true,
      orthoSize: 800,
      yawOrbit: true,
      ...isometric,
    };
    this.input = input
      || new PlayInput({ canvas, mouseSensitivity, invertY, getGamepads, pointerLock: false });
    this.yaw = THREE.MathUtils.degToRad(this.iso.yawDegrees);
    this.pitch = THREE.MathUtils.degToRad(this.iso.pitchDegrees);
    this.enabled = false;
  }

  get camera() {
    return this.pawn?.camera || null;
  }

  start() {
    this.yaw = THREE.MathUtils.degToRad(this.iso.yawDegrees);
    this.pitch = THREE.MathUtils.degToRad(this.iso.pitchDegrees);
    this.facingYaw = null;
    this.enabled = true;
    this._applyProjection();
    this.input.start();
    this._syncCameraFromPhysics();
  }

  stop() {
    this.enabled = false;
    this.input.stop();
  }

  setLookOptions(opts) {
    this.input.setLookOptions(opts);
  }

  setAspect(aspect) {
    this.aspect = aspect;
    this._applyProjection();
  }

  _applyProjection() {
    if (this.iso.orthographic !== false) {
      this.pawn.setOrthographic(toMeters(this.iso.orthoSize), this.aspect);
    } else {
      this.pawn.setPerspectiveFov(50);
      this.pawn.setAspect(this.aspect);
    }
  }

  update(dt = 1 / 60) {
    if (!this.enabled || !this.physics.playerBody) return;

    if (this.iso.yawOrbit !== false) {
      const look = this.input.consumeLookDelta();
      this.yaw += look.x;
    } else {
      this.input.consumeLookDelta();
    }

    const { wish, lookYaw, speedMps } = this.input.sampleMovement(dt, this.yaw, {
      moveSpeedEditorUnits: this.moveSpeed,
      applyLookFromStick: this.iso.yawOrbit !== false,
    });
    if (this.iso.yawOrbit !== false) this.yaw += lookYaw;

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
    this.pawn.root.rotation.set(0, 0, 0);
    // Body faces the cursor; camera-relative forward until the cursor gives a direction.
    this.pawn.setBodyYaw(this.facingYaw ?? this.yaw);

    const dist = toMeters(this.iso.distance);
    _offset.set(0, 0, dist);
    _offset.applyAxisAngle(_AXIS_X, -this.pitch);
    _offset.applyAxisAngle(_AXIS_Y, this.yaw);

    const { boom: boomOff, camera: camOff } = this.pawn.authoredOffsets;
    this.pawn.slots.boom.position.copy(_offset).add(boomOff);
    this.pawn.camera.position.set(camOff.x, camOff.y, camOff.z);

    _focusLocal.set(0, 0, 0);
    this.pawn.root.localToWorld(_focusWorld.copy(_focusLocal));
    this.pawn.camera.up.set(0, 1, 0);
    this.pawn.camera.lookAt(_focusWorld);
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
