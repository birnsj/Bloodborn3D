/**
 * Engine-neutral snap-helper math and vertex lists.
 * Positions are editor units. Runtime adapters convert from meters at the pick boundary.
 */

import { getContentWorldMatrix } from '../core/contentOffset.js';
import { mat4TransformPoint } from '../core/math3d.js';
import { isWorldSolidActor } from './brushBoolean.js';

const STRUCTURAL_SNAP_TYPES = [
  'Brush',
  'ConvexBrush',
  'Ramp',
  'Stair',
  'Column',
  'Arch',
  'CurvedWall',
  'ModularPiece',
];

const MESH_SNAP_TYPES = ['StaticMesh', 'PrimitiveMesh'];

/** Nearby highlight radius (CSS px). Click pick stays at the Geometry vertex threshold. */
export const SNAP_NEARBY_RADIUS_PX = 48;
/** Skip vertices farther than this from the camera so World Solid does not scan the whole map. */
export const SNAP_MAX_CAMERA_DISTANCE_M = 80;
export const SNAP_WELD_EPS = 0.05;

export function actorHasSnapVertices(actor) {
  if (!actor?.getComponent) return false;
  if (isWorldSolidActor(actor)) return true;
  for (const type of STRUCTURAL_SNAP_TYPES) {
    if (actor.getComponent(type)) return true;
  }
  for (const type of MESH_SNAP_TYPES) {
    if (actor.getComponent(type)) return true;
  }
  return false;
}

/**
 * @param {Array<{x:number,y:number,z:number}>} points
 * @param {number} [eps]
 */
export function weldUniquePoints(points, eps = SNAP_WELD_EPS) {
  const out = [];
  const epsSq = eps * eps;
  for (const p of points || []) {
    if (!p || !Number.isFinite(p.x) || !Number.isFinite(p.y) || !Number.isFinite(p.z)) continue;
    let found = false;
    for (const q of out) {
      const dx = p.x - q.x;
      const dy = p.y - q.y;
      const dz = p.z - q.z;
      if (dx * dx + dy * dy + dz * dz <= epsSq) {
        found = true;
        break;
      }
    }
    if (!found) out.push({ x: p.x, y: p.y, z: p.z });
  }
  return out;
}

/** Eight local box corners from Brush size (content-local editor units). */
export function brushBoxCornersLocal(size) {
  const hx = (Number(size?.x) || 0) * 0.5;
  const hy = (Number(size?.y) || 0) * 0.5;
  const hz = (Number(size?.z) || 0) * 0.5;
  const corners = [];
  for (const x of [-hx, hx]) {
    for (const y of [-hy, hy]) {
      for (const z of [-hz, hz]) {
        corners.push({ x, y, z });
      }
    }
  }
  return corners;
}

export function convexBrushLocalVertices(actor) {
  const convex = actor?.getComponent?.('ConvexBrush');
  const verts = convex?.geometry?.vertices;
  if (!Array.isArray(verts)) return [];
  return verts
    .filter((v) => v?.p)
    .map((v) => ({
      id: v.id,
      local: { x: v.p[0], y: v.p[1], z: v.p[2] },
    }));
}

/**
 * World-space snap vertices from actor data (no live mesh).
 * Brush uses 8 box corners; ConvexBrush uses geometry.vertices.
 * Other types need the live mesh (runtime).
 */
export function authoredSnapVerticesWorld(actor, world) {
  if (!actor || !world) return [];
  const mat = getContentWorldMatrix(actor, world);
  const convex = convexBrushLocalVertices(actor);
  if (convex.length) {
    return convex.map((v) => ({
      actorId: actor.id,
      local: v.local,
      world: mat4TransformPoint(mat, v.local),
    }));
  }
  const brush = actor.getComponent?.('Brush');
  if (brush?.size) {
    return brushBoxCornersLocal(brush.size).map((local) => ({
      actorId: actor.id,
      local,
      world: mat4TransformPoint(mat, local),
    }));
  }
  return [];
}

/**
 * Axis dropped by 2D snap: perpendicular to the active view.
 * Perspective keeps height (ignore Y) so a top-down-like snap does not change floor height.
 * @returns {'x'|'y'|'z'}
 */
export function lockedAxisForView(cameraMode) {
  const mode = String(cameraMode || 'perspective').toLowerCase();
  if (mode === 'front' || mode === 'back') return 'z';
  if (mode === 'left' || mode === 'right') return 'x';
  return 'y';
}

/**
 * World delta that moves `source` onto `target`.
 * @param {{x:number,y:number,z:number}} source
 * @param {{x:number,y:number,z:number}} target
 * @param {{ twoD?: boolean, lockedAxis?: 'x'|'y'|'z'|null }} [options]
 */
export function worldDeltaToMeet(source, target, options = {}) {
  if (!source || !target) return null;
  const delta = {
    x: target.x - source.x,
    y: target.y - source.y,
    z: target.z - source.z,
  };
  if (options.twoD) {
    const axis = options.lockedAxis || 'y';
    delta[axis] = 0;
  }
  return delta;
}

export function pointsAlmostEqual(a, b, eps = 1e-4) {
  if (!a || !b) return false;
  return Math.abs(a.x - b.x) <= eps
    && Math.abs(a.y - b.y) <= eps
    && Math.abs(a.z - b.z) <= eps;
}

export function addVec3(a, b) {
  return { x: a.x + b.x, y: a.y + b.y, z: a.z + b.z };
}

export function subVec3(a, b) {
  return { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z };
}
