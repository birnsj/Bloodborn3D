/**
 * Convex collision parts for a modular piece (editor units, piece-local).
 * Concave shapes (arch, corner) are split so every part is a convex hull.
 */

import { archOpeningProfile } from './shapes.js';

function boxPoints(x0, x1, y0, y1, z0, z1) {
  const points = [];
  for (const x of [x0, x1]) {
    for (const y of [y0, y1]) {
      for (const z of [z0, z1]) points.push([x, y, z]);
    }
  }
  return points;
}

function archParts(params) {
  const { width: w, height: h, depth: d } = params;
  const { halfWidth, points } = archOpeningProfile(params);
  const parts = [
    boxPoints(-w / 2, -halfWidth, 0, h, -d / 2, d / 2),
    boxPoints(halfWidth, w / 2, 0, h, -d / 2, d / 2),
  ];
  for (let i = 0; i < points.length - 1; i += 1) {
    const [x0, y0] = points[i];
    const [x1, y1] = points[i + 1];
    const part = [];
    for (const z of [-d / 2, d / 2]) {
      part.push([x0, y0, z], [x1, y1, z], [x1, h, z], [x0, h, z]);
    }
    parts.push(part);
  }
  return parts;
}

function cornerParts(params) {
  const { legA: a, legB: b, height: h, thickness: t } = params;
  return [
    boxPoints(-a / 2, a / 2, 0, h, -b / 2, -b / 2 + t),
    boxPoints(-a / 2, -a / 2 + t, 0, h, -b / 2 + t, b / 2),
  ];
}

/** All unique vertex positions across the built surfaces, as one hull. */
function hullOfSurfaces(surfaces) {
  const seen = new Map();
  for (const surface of surfaces) {
    const p = surface.positions;
    for (let i = 0; i < p.length; i += 3) {
      seen.set(`${p[i]},${p[i + 1]},${p[i + 2]}`, [p[i], p[i + 1], p[i + 2]]);
    }
  }
  return [...seen.values()];
}

export function buildCollisionParts(shape, params, surfaces) {
  if (shape === 'arch') return archParts(params);
  if (shape === 'corner') return cornerParts(params);
  const hull = hullOfSurfaces(surfaces);
  return hull.length >= 4 ? [hull] : [];
}
