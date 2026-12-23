/**
 * Player spawn facing. Play looks along (-sin yaw, 0, -cos yaw), which is the
 * spawn actor's local -Z after its world rotation. Euler Y alone is not that
 * yaw: a saved turn of 180° can decompose to X=-180, Y=0, Z=-180.
 */
import { mat4TransformDirection, transformToMatrix } from './math3d.js';

const FLAT_EPS = 1e-8;

/** Yaw in degrees for a world or local forward vector. Straight up/down keeps yaw 0. */
export function yawDegreesFromForward(forward) {
  const fx = Number(forward?.x) || 0;
  const fz = Number(forward?.z) || 0;
  if (Math.hypot(fx, fz) < FLAT_EPS) return 0;
  return Math.atan2(-fx, -fz) * (180 / Math.PI);
}

/** Yaw in degrees from a column-major matrix whose local -Z is the look direction. */
export function spawnYawDegreesFromMatrix(matrix) {
  return yawDegreesFromForward(mat4TransformDirection(matrix, { x: 0, y: 0, z: -1 }));
}

/** Yaw in degrees of a local Euler rotation (degrees, XYZ). */
export function spawnYawDegreesFromRotation(rotation) {
  return spawnYawDegreesFromMatrix(transformToMatrix({
    position: { x: 0, y: 0, z: 0 },
    rotation: {
      x: Number(rotation?.x) || 0,
      y: Number(rotation?.y) || 0,
      z: Number(rotation?.z) || 0,
    },
    scale: { x: 1, y: 1, z: 1 },
  }));
}

/** Same facing as `rotation`, stored as yaw only so the floor arrow stays flat. */
export function yawOnlySpawnRotation(rotation) {
  return { x: 0, y: spawnYawDegreesFromRotation(rotation), z: 0 };
}
