/**
 * Aim down sights for the equipped weapon.
 * Blends the grip node so the Aim socket sits on the view axis, and narrows the camera FOV.
 * The hold keeps `weaponAttach`. Weapons without an Aim socket get no aim.
 */
import * as THREE from 'three';
import { findAimSocket } from '../../prefabs/prefabSockets.js';

/** Distance from the eye to the Aim socket while aiming (meters). */
export const AIM_EYE_DISTANCE_M = 0.35;
/** Share of walk motion and lag left at full aim. */
const AIMED_MOTION = 0.2;

/** Transform of `node` relative to `ancestor`, ignoring `ancestor`'s own transform. */
function localTo(ancestor, node, out) {
  out.identity();
  for (let n = node; n && n !== ancestor; n = n.parent) {
    n.updateMatrix();
    out.premultiply(n.matrix);
  }
  return out;
}

/**
 * Create before any clip plays: the socket pose is read once, at rest.
 * @returns {ReturnType<typeof buildAim>|null}
 */
export function createEquippedWeaponAim({ camera, visuals, definition } = {}) {
  const socket = findAimSocket(definition?.sockets);
  const node = socket && visuals?.gripRoot?.getObjectByName(socket.id);
  if (!camera || !node) return null;
  const zoom = Math.max(1, Number(definition.weapon?.aimZoom) || 1);
  const seconds = Math.max(0, Number(definition.weapon?.aimSeconds) || 0);
  return buildAim({ camera, hold: visuals.hold, grip: visuals.gripRoot, node, zoom, seconds });
}

function buildAim({ camera, hold, grip, node, zoom, seconds }) {
  const restPos = grip.position.clone();
  const restRot = grip.quaternion.clone();
  const sightPos = new THREE.Vector3();
  const sightRot = new THREE.Quaternion();
  localTo(grip, node, new THREE.Matrix4()).decompose(sightPos, sightRot, new THREE.Vector3());
  sightPos.multiply(grip.scale);

  const holdMatrix = new THREE.Matrix4();
  const target = new THREE.Matrix4();
  const aimPos = new THREE.Vector3();
  const aimRot = new THREE.Quaternion();
  const scratch = new THREE.Vector3();
  const offset = new THREE.Vector3();
  const baseFov = camera.fov;
  let progress = 0;
  let blend = 0;

  function solveTarget() {
    aimRot.copy(sightRot).invert();
    offset.copy(sightPos).applyQuaternion(aimRot).negate();
    offset.z -= AIM_EYE_DISTANCE_M;
    target.compose(offset, aimRot, grip.scale);
    hold.updateMatrix();
    holdMatrix.copy(hold.matrix).invert();
    target.premultiply(holdMatrix).decompose(aimPos, aimRot, scratch);
  }

  function apply() {
    blend = progress * progress * (3 - 2 * progress);
    if (blend > 0) {
      solveTarget();
      grip.position.lerpVectors(restPos, aimPos, blend);
      grip.quaternion.slerpQuaternions(restRot, aimRot, blend);
    } else {
      grip.position.copy(restPos);
      grip.quaternion.copy(restRot);
    }
    if (Number.isFinite(baseFov)) {
      const half = Math.tan(THREE.MathUtils.degToRad(baseFov) / 2) / (1 + (zoom - 1) * blend);
      camera.fov = blend > 0 ? THREE.MathUtils.radToDeg(2 * Math.atan(half)) : baseFov;
      camera.updateProjectionMatrix();
    }
  }

  return {
    /** @param {boolean} wanted */
    update(dt, wanted) {
      const goal = wanted ? 1 : 0;
      if (progress === goal) {
        // The preview can move the hold while aimed.
        if (goal === 1) apply();
        return;
      }
      const delta = seconds > 0 ? Math.max(0, Number(dt) || 0) / seconds : 1;
      progress = goal > progress ? Math.min(1, progress + delta) : Math.max(0, progress - delta);
      apply();
    },
    getBlend() { return blend; },
    isAimed() { return blend >= 0.5; },
    getMotionScale() { return 1 + (AIMED_MOTION - 1) * blend; },
    getLookScale() { return 1 / (1 + (zoom - 1) * blend); },
    reset() {
      progress = 0;
      apply();
    },
  };
}
