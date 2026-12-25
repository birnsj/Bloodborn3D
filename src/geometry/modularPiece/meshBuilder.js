/**
 * Triangle mesh for every modular shape, engine-neutral.
 *
 * Positions are piece-local editor units (origin at bottom-center).
 * Triangles are wound counter-clockwise seen from outside.
 * UVs are physical: surface length / 100, so one UV unit is one meter. Each surface
 * is anchored at its own lower-left corner and is never mirrored.
 */

import { roundCoord, vertexMap } from '../convexBrush.js';
import { TEXTURE_TILE_EDITOR_UNITS } from '../uvMapping.js';
import {
  archOpeningProfile,
  normalizeShape,
  normalizeShapeParams,
  shapeBoundsLocalEu,
  shapeDimensionsEu,
  validateShapeParams,
} from './shapes.js';
import { buildCollisionParts } from './collisionParts.js';

const TILE = TEXTURE_TILE_EDITOR_UNITS;
const SMOOTH_LIMIT = Math.cos((30 * Math.PI) / 180);

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const unit = (a) => {
  const len = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / len, a[1] / len, a[2] / len];
};

const createSurface = (id) => ({ id, positions: [], normals: [], uvs: [] });

/** Append one triangle, swapping two corners when it faces away from its normals. */
function pushTriangle(surface, corners) {
  const [a, b, c] = corners;
  const face = cross(sub(b.p, a.p), sub(c.p, a.p));
  const outward = [
    a.n[0] + b.n[0] + c.n[0],
    a.n[1] + b.n[1] + c.n[1],
    a.n[2] + b.n[2] + c.n[2],
  ];
  const ordered = dot(face, outward) < 0 ? [a, c, b] : [a, b, c];
  for (const corner of ordered) {
    surface.positions.push(...corner.p.map((v) => roundCoord(v) + 0));
    surface.normals.push(...corner.n);
    surface.uvs.push(...corner.uv);
  }
}

/**
 * Fan start for a convex polygon that may hold collinear split points; picking the
 * wrong start would emit zero-area triangles.
 */
function fanStart(points) {
  const n = points.length;
  for (let s = 0; s < n; s += 1) {
    let ok = true;
    for (let i = 1; i < n - 1; i += 1) {
      const area = cross(
        sub(points[(s + i) % n], points[s]),
        sub(points[(s + i + 1) % n], points[s]),
      );
      if (Math.hypot(area[0], area[1], area[2]) < 1e-6) {
        ok = false;
        break;
      }
    }
    if (ok) return s;
  }
  return 0;
}

/**
 * Flat surface made of convex polygons sharing one UV anchor.
 * "Up" on the texture is world up projected onto the face; flat top and bottom
 * faces use -Z and +Z so the grid reads upright from the front.
 */
function planarSurface(id, polygons, normal) {
  const n = unit(normal);
  const up = Math.abs(n[1]) > 0.999
    ? [0, 0, n[1] > 0 ? -1 : 1]
    : unit([-n[1] * n[0], 1 - n[1] * n[1], -n[1] * n[2]]);
  const right = unit(cross(up, n));

  let minU = Infinity;
  let minV = Infinity;
  for (const polygon of polygons) {
    for (const p of polygon) {
      minU = Math.min(minU, dot(p, right));
      minV = Math.min(minV, dot(p, up));
    }
  }

  const surface = createSurface(id);
  const corner = (p) => ({
    p,
    n,
    uv: [(dot(p, right) - minU) / TILE, (dot(p, up) - minV) / TILE],
  });
  for (const polygon of polygons) {
    const s = fanStart(polygon);
    const at = (i) => polygon[(s + i) % polygon.length];
    for (let i = 1; i < polygon.length - 1; i += 1) {
      pushTriangle(surface, [corner(at(0)), corner(at(i)), corner(at(i + 1))]);
    }
  }
  return surface;
}

function boxSurfaces({ width: w, height: h, depth: d }) {
  const x = w / 2;
  const z = d / 2;
  return [
    planarSurface('px', [[[x, 0, z], [x, 0, -z], [x, h, -z], [x, h, z]]], [1, 0, 0]),
    planarSurface('nx', [[[-x, 0, -z], [-x, 0, z], [-x, h, z], [-x, h, -z]]], [-1, 0, 0]),
    planarSurface('py', [[[-x, h, z], [x, h, z], [x, h, -z], [-x, h, -z]]], [0, 1, 0]),
    planarSurface('ny', [[[-x, 0, -z], [x, 0, -z], [x, 0, z], [-x, 0, z]]], [0, -1, 0]),
    planarSurface('pz', [[[-x, 0, z], [x, 0, z], [x, h, z], [-x, h, z]]], [0, 0, 1]),
    planarSurface('nz', [[[x, 0, -z], [-x, 0, -z], [-x, h, -z], [x, h, -z]]], [0, 0, -1]),
  ];
}

/** Angle 0 faces +Z; the seam sits at the back so any partial cell is out of view. */
const ringAngle = (i, count) => -Math.PI + (i * 2 * Math.PI) / count;
const ringPoint = (radius, angle, y) => [radius * Math.sin(angle), y, radius * Math.cos(angle)];

function discSurface(id, radius, y, count, normal) {
  const polygon = [];
  for (let i = 0; i < count; i += 1) polygon.push(ringPoint(radius, ringAngle(i, count), y));
  return planarSurface(id, [polygon], normal);
}

function cylinderSurfaces({ radius: r, height: h, segments: count }) {
  const side = createSurface('side');
  const corner = (i, y) => {
    const angle = ringAngle(i, count);
    return {
      p: ringPoint(r, angle, y),
      n: [Math.sin(angle), 0, Math.cos(angle)],
      uv: [(r * (angle + Math.PI)) / TILE, y / TILE],
    };
  };
  for (let i = 0; i < count; i += 1) {
    pushTriangle(side, [corner(i, 0), corner(i + 1, 0), corner(i + 1, h)]);
    pushTriangle(side, [corner(i, 0), corner(i + 1, h), corner(i, h)]);
  }
  return [
    side,
    discSurface('capTop', r, h, count, [0, 1, 0]),
    discSurface('capBottom', r, 0, count, [0, -1, 0]),
  ];
}

/** Side UVs are the unrolled sector of the cone, so lengths along it stay true. */
function coneSurfaces({ radius: r, height: h, segments: count }) {
  const slant = Math.hypot(r, h);
  const flat = (angle) => {
    const alpha = (angle * r) / slant;
    return [slant * Math.sin(alpha), -slant * Math.cos(alpha)];
  };
  let minU = 0;
  let minV = 0;
  for (let i = 0; i <= count; i += 1) {
    const [u, v] = flat(ringAngle(i, count));
    minU = Math.min(minU, u);
    minV = Math.min(minV, v);
  }
  const uvAt = ([u, v]) => [(u - minU) / TILE, (v - minV) / TILE];
  const normalAt = (angle) => unit([h * Math.sin(angle), r, h * Math.cos(angle)]);

  const side = createSurface('side');
  for (let i = 0; i < count; i += 1) {
    const a0 = ringAngle(i, count);
    const a1 = ringAngle(i + 1, count);
    pushTriangle(side, [
      { p: ringPoint(r, a0, 0), n: normalAt(a0), uv: uvAt(flat(a0)) },
      { p: ringPoint(r, a1, 0), n: normalAt(a1), uv: uvAt(flat(a1)) },
      { p: [0, h, 0], n: normalAt((a0 + a1) / 2), uv: uvAt([0, 0]) },
    ]);
  }
  return [side, discSurface('capBottom', r, 0, count, [0, -1, 0])];
}

// Outward axis, texture-right and texture-up for the six cube-sphere patches.
const SPHERE_PATCHES = [
  ['px', [1, 0, 0], [0, 0, -1], [0, 1, 0]],
  ['nx', [-1, 0, 0], [0, 0, 1], [0, 1, 0]],
  ['py', [0, 1, 0], [1, 0, 0], [0, 0, -1]],
  ['ny', [0, -1, 0], [1, 0, 0], [0, 0, 1]],
  ['pz', [0, 0, 1], [1, 0, 0], [0, 1, 0]],
  ['nz', [0, 0, -1], [-1, 0, 0], [0, 1, 0]],
];

/**
 * Cube-sphere. A sphere cannot carry an undistorted grid; this keeps spacing exact
 * along each patch's center lines and bounds the stretch elsewhere.
 */
function sphereSurfaces({ radius: r, segments: count }) {
  const n = count / 4;
  const quarter = Math.PI / 4;
  return SPHERE_PATCHES.map(([id, axis, right, up]) => {
    const surface = createSurface(id);
    const corner = (i, j) => {
      const s = -1 + (2 * i) / n;
      const t = -1 + (2 * j) / n;
      const a = Math.tan(quarter * s);
      const b = Math.tan(quarter * t);
      const dir = unit([0, 1, 2].map((k) => axis[k] + right[k] * a + up[k] * b));
      return {
        p: [dir[0] * r, r + dir[1] * r, dir[2] * r],
        n: dir,
        uv: [(r * quarter * (s + 1)) / TILE, (r * quarter * (t + 1)) / TILE],
      };
    };
    for (let i = 0; i < n; i += 1) {
      for (let j = 0; j < n; j += 1) {
        pushTriangle(surface, [corner(i, j), corner(i + 1, j), corner(i + 1, j + 1)]);
        pushTriangle(surface, [corner(i, j), corner(i + 1, j + 1), corner(i, j + 1)]);
      }
    }
    return surface;
  });
}

/** Right-triangle footprint: right angle at the -X / -Z corner, extruded upward. */
function wedgeSurfaces({ width: w, height: h, depth: d }) {
  const x = w / 2;
  const z = d / 2;
  const a = [-x, 0, -z];
  const b = [x, 0, -z];
  const c = [-x, 0, z];
  const up = (p) => [p[0], h, p[2]];
  return [
    planarSurface('bottom', [[a, b, c]], [0, -1, 0]),
    planarSurface('top', [[up(a), up(b), up(c)]], [0, 1, 0]),
    planarSurface('sideZ', [[a, b, up(b), up(a)]], [0, 0, -1]),
    planarSurface('diagonal', [[b, c, up(c), up(b)]], [d, 0, w]),
    planarSurface('sideX', [[c, a, up(a), up(c)]], [-1, 0, 0]),
  ];
}

/** Full triangular prism: low end at -Z, high end at +Z. */
function rampSurfaces({ width: w, rise: r, length: len }) {
  const x = w / 2;
  const z = len / 2;
  const a = [-x, 0, -z];
  const b = [x, 0, -z];
  const c = [-x, 0, z];
  const d = [x, 0, z];
  const e = [-x, r, z];
  const f = [x, r, z];
  return [
    planarSurface('bottom', [[a, b, d, c]], [0, -1, 0]),
    planarSurface('slope', [[a, b, f, e]], [0, len, -r]),
    planarSurface('high', [[c, d, f, e]], [0, 0, 1]),
    planarSurface('sideNeg', [[a, c, e]], [-1, 0, 0]),
    planarSurface('sidePos', [[b, d, f]], [1, 0, 0]),
  ];
}

/** Inside of the arch opening, unrolled along the path up one leg and down the other. */
function passageSurface(path, depth) {
  const normals = [];
  for (let i = 0; i < path.length - 1; i += 1) {
    const dx = path[i + 1][0] - path[i][0];
    const dy = path[i + 1][1] - path[i][1];
    // Zero-length legs happen when the spring line sits on the floor.
    normals.push(dx || dy ? unit([dy, -dx, 0]) : null);
  }
  const smoothed = (segment, neighbor) => {
    const own = normals[segment];
    const other = normals[neighbor];
    if (!other || dot(own, other) < SMOOTH_LIMIT) return own;
    return unit([own[0] + other[0], own[1] + other[1], 0]);
  };

  const surface = createSurface('passage');
  let along = 0;
  for (let i = 0; i < path.length - 1; i += 1) {
    if (!normals[i]) continue;
    const [x0, y0] = path[i];
    const [x1, y1] = path[i + 1];
    const step = Math.hypot(x1 - x0, y1 - y0);
    const start = { x: x0, y: y0, u: along / TILE, n: smoothed(i, i - 1) };
    const end = { x: x1, y: y1, u: (along + step) / TILE, n: smoothed(i, i + 1) };
    const corner = (at, z) => ({
      p: [at.x, at.y, z],
      n: at.n,
      uv: [at.u, (z + depth / 2) / TILE],
    });
    pushTriangle(surface, [corner(start, -depth / 2), corner(end, -depth / 2), corner(end, depth / 2)]);
    pushTriangle(surface, [corner(start, -depth / 2), corner(end, depth / 2), corner(start, depth / 2)]);
    along += step;
  }
  return surface;
}

function archSurfaces(params) {
  const { width: w, height: h, depth: d } = params;
  const { halfWidth: hw, springY, points } = archOpeningProfile(params);
  const x = w / 2;
  const z = d / 2;

  const outline = [
    [[-x, 0], [-hw, 0], [-hw, springY], [-hw, h], [-x, h]],
    [[hw, 0], [x, 0], [x, h], [hw, h], [hw, springY]],
  ];
  for (let i = 0; i < points.length - 1; i += 1) {
    const [x0, y0] = points[i];
    const [x1, y1] = points[i + 1];
    outline.push([[x0, y0], [x1, y1], [x1, h], [x0, h]]);
  }
  const face = (depthAt) => outline.map((polygon) => polygon.map(([px, py]) => [px, py, depthAt]));

  const xs = [-x, ...points.map((p) => p[0]), x];
  const top = [];
  for (let i = 0; i < xs.length - 1; i += 1) {
    top.push([[xs[i], h, z], [xs[i + 1], h, z], [xs[i + 1], h, -z], [xs[i], h, -z]]);
  }

  return [
    planarSurface('front', face(z), [0, 0, 1]),
    planarSurface('back', face(-z), [0, 0, -1]),
    planarSurface('outerLeft', [[[-x, 0, -z], [-x, 0, z], [-x, h, z], [-x, h, -z]]], [-1, 0, 0]),
    planarSurface('outerRight', [[[x, 0, z], [x, 0, -z], [x, h, -z], [x, h, z]]], [1, 0, 0]),
    planarSurface('top', top, [0, 1, 0]),
    planarSurface('bottom', [
      [[-x, 0, -z], [-hw, 0, -z], [-hw, 0, z], [-x, 0, z]],
      [[hw, 0, -z], [x, 0, -z], [x, 0, z], [hw, 0, z]],
    ], [0, -1, 0]),
    passageSurface([[-hw, 0], ...points, [hw, 0]], d),
  ];
}

/** L-shaped wall corner: leg A along X at -Z, leg B along Z at -X. */
function cornerSurfaces({ legA, legB, height: h, thickness: t }) {
  const x0 = -legA / 2;
  const x1 = x0 + t;
  const x2 = legA / 2;
  const z0 = -legB / 2;
  const z1 = z0 + t;
  const z2 = legB / 2;
  const cap = (y) => [
    [[x0, y, z0], [x2, y, z0], [x2, y, z1], [x1, y, z1], [x0, y, z1]],
    [[x0, y, z1], [x1, y, z1], [x1, y, z2], [x0, y, z2]],
  ];
  const wall = (ax, az, bx, bz) => [[ax, 0, az], [bx, 0, bz], [bx, h, bz], [ax, h, az]];
  return [
    planarSurface('bottom', cap(0), [0, -1, 0]),
    planarSurface('top', cap(h), [0, 1, 0]),
    planarSurface('outerZ', [wall(x0, z0, x2, z0)], [0, 0, -1]),
    planarSurface('endA', [wall(x2, z0, x2, z1)], [1, 0, 0]),
    planarSurface('innerZ', [wall(x2, z1, x1, z1)], [0, 0, 1]),
    planarSurface('innerX', [wall(x1, z1, x1, z2)], [1, 0, 0]),
    planarSurface('endB', [wall(x1, z2, x0, z2)], [0, 0, 1]),
    // Split at z1 so the edges meet the two cap polygons exactly.
    planarSurface('outerX', [wall(x0, z2, x0, z1), wall(x0, z1, x0, z0)], [-1, 0, 0]),
  ];
}

function customSurfaces({ geometry }) {
  const points = vertexMap(geometry);
  return geometry.faces.map((face) => {
    const polygon = face.loop.map((id) => points.get(id));
    const normal = [0, 0, 0];
    for (let i = 0; i < polygon.length; i += 1) {
      const a = polygon[i];
      const b = polygon[(i + 1) % polygon.length];
      normal[0] += (a[1] - b[1]) * (a[2] + b[2]);
      normal[1] += (a[2] - b[2]) * (a[0] + b[0]);
      normal[2] += (a[0] - b[0]) * (a[1] + b[1]);
    }
    return planarSurface(face.id, [polygon], normal);
  });
}

const BUILDERS = {
  box: boxSurfaces,
  cylinder: cylinderSurfaces,
  sphere: sphereSurfaces,
  cone: coneSurfaces,
  wedge: wedgeSurfaces,
  ramp: rampSurfaces,
  arch: archSurfaces,
  corner: cornerSurfaces,
  custom: customSurfaces,
};

/**
 * @returns {{
 *   ok: boolean,
 *   errors: Array<{ field: string|null, message: string }>,
 *   shape: string,
 *   params: object,
 *   dimensionsEu: {x:number,y:number,z:number},
 *   boundsLocalEu: {min:object,max:object},
 *   surfaces: Array<{ id: string, positions: number[], normals: number[], uvs: number[] }>,
 *   collisionParts: number[][][],
 * }}
 */
export function buildModularPiece(rawShape, rawParams) {
  const shape = normalizeShape(rawShape);
  const params = normalizeShapeParams(shape, rawParams);
  const errors = validateShapeParams(shape, params);
  const base = {
    ok: errors.length === 0,
    errors,
    shape,
    params,
    dimensionsEu: { x: 0, y: 0, z: 0 },
    boundsLocalEu: { min: { x: 0, y: 0, z: 0 }, max: { x: 0, y: 0, z: 0 } },
    surfaces: [],
    collisionParts: [],
  };
  if (errors.length) return base;
  const surfaces = BUILDERS[shape](params);
  return {
    ...base,
    dimensionsEu: shapeDimensionsEu(shape, params),
    boundsLocalEu: shapeBoundsLocalEu(shape, params),
    surfaces,
    collisionParts: buildCollisionParts(shape, params, surfaces),
  };
}
