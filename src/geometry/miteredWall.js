/**
 * Mitered straight-wall prism corners / collider points (editor units). Engine-neutral.
 * The Three.js mesh builder lives in runtime/miteredWallGeometry.js.
 */

import { toMeters } from '../core/units.js';
import { getWallAxes } from '../runtime/wallOpenings.js';
import { getMiteredWallFootprint } from '../runtime/wallEndpoints.js';

/**
 * Eight corners of the mitered prism (bottom 0-3, top 4-7).
 */
export function getMiteredWallCorners(size, miterStart = 0, miterEnd = 0) {
  const axes = getWallAxes(size);
  const halfH = axes.height * 0.5;
  const foot = getMiteredWallFootprint(size, miterStart, miterEnd);
  const bottom = foot.map((p) => ({ ...p, y: -halfH }));
  const top = foot.map((p) => ({ ...p, y: halfH }));
  return { bottom, top, axes };
}

/** Flat meters for Rapier convexHull. */
export function miteredWallPointsToMetersFlat(size, miterStart, miterEnd, scale = { x: 1, y: 1, z: 1 }) {
  const { bottom, top } = getMiteredWallCorners(size, miterStart, miterEnd);
  const pts = [...bottom, ...top];
  const out = new Float32Array(pts.length * 3);
  for (let i = 0; i < pts.length; i += 1) {
    out[i * 3] = toMeters(pts[i].x * (scale.x || 1));
    out[i * 3 + 1] = toMeters(pts[i].y * (scale.y || 1));
    out[i * 3 + 2] = toMeters(pts[i].z * (scale.z || 1));
  }
  return out;
}

export function brushHasMiters(brush) {
  return Math.abs(Number(brush?.miterStart) || 0) > 0.01
    || Math.abs(Number(brush?.miterEnd) || 0) > 0.01;
}
