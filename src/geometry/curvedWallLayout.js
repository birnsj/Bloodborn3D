/**
 * Curved wall layout, endpoints and collider solids (editor units). Engine-neutral.
 * Local space: circle center at origin XZ; Y = 0 at wall mid-height.
 * The Three.js mesh builder lives in runtime/curvedWallGeometry.js.
 */

import {
  DEFAULT_CURVED_WALL_RADIUS,
  DEFAULT_CURVED_WALL_RESOLUTION,
  DEFAULT_CURVED_WALL_SWEEP,
} from '../components/CurvedWallComponent.js';
import { WALL_MODULE_SIZE, WALL_THICKNESS } from '../core/units.js';

export function curvedWallDims(wall) {
  const radius = Math.max(1, Number(wall.radius) || DEFAULT_CURVED_WALL_RADIUS);
  const thickness = Math.max(1, Number(wall.thickness) || WALL_THICKNESS);
  const height = Math.max(1, Number(wall.height) || WALL_MODULE_SIZE);
  const sweepAngle = Math.max(1, Math.min(360, Number(wall.sweepAngle) || DEFAULT_CURVED_WALL_SWEEP));
  const startAngle = Number(wall.startAngle) || 0;
  const clockwise = Boolean(wall.clockwise);
  const res = Math.max(
    4,
    Math.min(128, Math.round(Number(wall.curveResolution) || DEFAULT_CURVED_WALL_RESOLUTION)),
  );
  // Keep a hollow passage for full circles: centerline radius must exceed half thickness.
  const r = Math.max(radius, thickness * 0.5 + 1);
  const innerR = Math.max(1, r - thickness * 0.5);
  const outerR = r + thickness * 0.5;
  const sweepRad = (sweepAngle * Math.PI) / 180;
  const startRad = (startAngle * Math.PI) / 180;
  const sign = clockwise ? -1 : 1;
  return {
    radius: r,
    thickness,
    height,
    sweepAngle,
    startAngle,
    clockwise,
    res,
    innerR,
    outerR,
    sweepRad,
    startRad,
    sign,
    y0: -height * 0.5,
    y1: height * 0.5,
    miterStart: Number(wall.miterStart) || 0,
    miterEnd: Number(wall.miterEnd) || 0,
  };
}

/** Closed ring when sweep is effectively 360°. */
export function isClosedCurvedWall(wall) {
  return Math.abs((Number(wall.sweepAngle) || 0) - 360) < 0.01;
}

export function getCurvedWallAabbSize(wall) {
  const d = curvedWallDims(wall);
  const samples = Math.max(8, d.res);
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (let i = 0; i <= samples; i += 1) {
    const t = i / samples;
    const a = d.startRad + d.sign * d.sweepRad * t;
    for (const r of [d.innerR, d.outerR]) {
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      minX = Math.min(minX, x);
      maxX = Math.max(maxX, x);
      minZ = Math.min(minZ, z);
      maxZ = Math.max(maxZ, z);
    }
  }
  return {
    x: Math.max(1, maxX - minX),
    y: d.height,
    z: Math.max(1, maxZ - minZ),
  };
}

/**
 * World-local endpoint descriptors (actor-local positions / unit tangents).
 * tangent points along increasing sweep (direction of travel along the wall).
 */
export function getCurvedWallLocalEndpoints(wall) {
  const d = curvedWallDims(wall);
  const make = (angleRad, which) => {
    const c = Math.cos(angleRad);
    const s = Math.sin(angleRad);
    const radial = { x: c, y: 0, z: s };
    // Tangent: perpendicular to radial in XZ, following sweep direction.
    const tangent = {
      x: -s * d.sign,
      y: 0,
      z: c * d.sign,
    };
    return {
      id: which,
      position: { x: c * d.radius, y: 0, z: s * d.radius },
      tangent,
      outwardNormal: radial,
      inwardNormal: { x: -c, y: 0, z: -s },
      halfThickness: d.thickness * 0.5,
      halfHeight: d.height * 0.5,
      angleRad,
    };
  };
  const start = make(d.startRad, 'start');
  const end = make(d.startRad + d.sign * d.sweepRad, 'end');
  return { start, end, dims: d };
}

/** Arc length along centerline (editor units). */
export function getCurvedWallArcLength(wall) {
  const d = curvedWallDims(wall);
  return d.radius * d.sweepRad;
}

/**
 * Oriented box colliders approximating the curved wall (one per segment).
 * Each solid: center, size, localRotation (euler degrees yaw about Y).
 */
export function getCurvedWallColliderSolids(wall) {
  const d = curvedWallDims(wall);
  const n = Math.max(4, d.res);
  const solids = [];
  for (let i = 0; i < n; i += 1) {
    const t0 = i / n;
    const t1 = (i + 1) / n;
    const a0 = d.startRad + d.sign * d.sweepRad * t0;
    const a1 = d.startRad + d.sign * d.sweepRad * t1;
    const am = (a0 + a1) * 0.5;
    const chord = d.radius * Math.abs(a1 - a0);
    const yawDeg = (am * 180) / Math.PI + (d.sign > 0 ? 90 : -90);
    solids.push({
      center: {
        x: Math.cos(am) * d.radius,
        y: 0,
        z: Math.sin(am) * d.radius,
      },
      size: {
        x: Math.max(1, chord * 1.02),
        y: d.height,
        z: d.thickness,
      },
      localRotation: { x: 0, y: yawDeg, z: 0 },
      role: 'segment',
    });
  }
  return solids;
}
