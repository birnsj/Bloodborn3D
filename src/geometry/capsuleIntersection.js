/**
 * Pure capsule / ball overlap tests (engine-neutral).
 * Capsule = finite segment (a→b) + radius. Ball = center + radius.
 */

/**
 * Closest distance between two finite 3D segments.
 * @param {{ x: number, y: number, z: number }} a0
 * @param {{ x: number, y: number, z: number }} a1
 * @param {{ x: number, y: number, z: number }} b0
 * @param {{ x: number, y: number, z: number }} b1
 * @returns {number}
 */
export function segmentSegmentDistance(a0, a1, b0, b1) {
  const ax = a1.x - a0.x;
  const ay = a1.y - a0.y;
  const az = a1.z - a0.z;
  const bx = b1.x - b0.x;
  const by = b1.y - b0.y;
  const bz = b1.z - b0.z;
  const rx = a0.x - b0.x;
  const ry = a0.y - b0.y;
  const rz = a0.z - b0.z;
  const aa = ax * ax + ay * ay + az * az;
  const bb = bx * bx + by * by + bz * bz;
  const ab = ax * bx + ay * by + az * bz;
  const ar = ax * rx + ay * ry + az * rz;
  const br = bx * rx + by * ry + bz * rz;
  const EPS = 1e-10;
  let s;
  let t;
  if (aa <= EPS && bb <= EPS) {
    return Math.hypot(rx, ry, rz);
  }
  if (aa <= EPS) {
    s = 0;
    t = clamp01(br / bb);
  } else if (bb <= EPS) {
    t = 0;
    s = clamp01(-ar / aa);
  } else {
    const denom = aa * bb - ab * ab;
    s = Math.abs(denom) > EPS ? clamp01((ab * br - bb * ar) / denom) : 0;
    t = (ab * s + br) / bb;
    if (t < 0) {
      t = 0;
      s = clamp01(-ar / aa);
    } else if (t > 1) {
      t = 1;
      s = clamp01((ab - ar) / aa);
    }
  }
  const dx = (a0.x + ax * s) - (b0.x + bx * t);
  const dy = (a0.y + ay * s) - (b0.y + by * t);
  const dz = (a0.z + az * s) - (b0.z + bz * t);
  return Math.hypot(dx, dy, dz);
}

function clamp01(v) {
  if (v < 0) return 0;
  if (v > 1) return 1;
  return v;
}

/**
 * @param {{ kind: 'capsule'|'ball', radius: number, a?: object, b?: object, center?: object }} shape
 * @returns {{ a: object, b: object, radius: number }|null}
 */
function asCapsule(shape) {
  if (!shape || !(shape.radius > 0)) return null;
  if (shape.kind === 'ball' && shape.center) {
    return { a: shape.center, b: shape.center, radius: shape.radius };
  }
  if (shape.kind === 'capsule' && shape.a && shape.b) {
    return { a: shape.a, b: shape.b, radius: shape.radius };
  }
  return null;
}

/**
 * True when two capsules/balls overlap (distance < sum of radii).
 * @param {object} shapeA
 * @param {object} shapeB
 * @param {number} [epsilon]
 */
export function capsulesOverlap(shapeA, shapeB, epsilon = 1e-4) {
  const a = asCapsule(shapeA);
  const b = asCapsule(shapeB);
  if (!a || !b) return false;
  const dist = segmentSegmentDistance(a.a, a.b, b.a, b.b);
  return dist < a.radius + b.radius - epsilon;
}

/**
 * Pairwise overlaps among shapes. Each shape needs `{ key, ...capsuleOrBall }`.
 * @param {Array<object>} shapes
 * @param {(keyA: string, keyB: string) => boolean} [shouldSkip]
 * @returns {{ count: number, pairs: Array<{ a: string, b: string }>, keys: Set<string> }}
 */
export function findCapsuleOverlaps(shapes, shouldSkip = null) {
  const list = Array.isArray(shapes) ? shapes.filter((s) => s && s.key) : [];
  const pairs = [];
  const keys = new Set();
  for (let i = 0; i < list.length; i += 1) {
    for (let j = i + 1; j < list.length; j += 1) {
      const ka = String(list[i].key);
      const kb = String(list[j].key);
      if (shouldSkip?.(ka, kb) || shouldSkip?.(kb, ka)) continue;
      if (!capsulesOverlap(list[i], list[j])) continue;
      pairs.push({ a: ka, b: kb });
      keys.add(ka);
      keys.add(kb);
    }
  }
  return { count: pairs.length, pairs, keys };
}
