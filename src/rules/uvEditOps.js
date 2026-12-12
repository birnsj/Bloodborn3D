/**
 * UV edit mode math (pure data, no Three.js / React).
 *
 * A face is textured by a chain of layers:   t = F( A( p ) )
 *   p  density UV of the face (position / 100 editor units, along the face's own axes)
 *   A  actor-level `uv`          (Object target edits this layer)
 *   F  per-surface `faceUVs[id]` (Face target edits this layer)
 * Each layer is `{ scale, offset, rotation(deg) }` applied as scale -> rotate -> offset
 * (see geometry/uvMapping.js), so a layer is the affine map  out = R(rot) * S * in + offset.
 *
 * The viewport hands us a "frame" of the face under the mouse:
 *   origin, normal, e1, e2   plane basis, normal toward the viewer, (e1, e2, normal) right handed
 *   center                   face centre (the pivot), world metres
 *   J                        2x2 Jacobian dt/dx: composed UV change per editor unit moved in (e1, e2)
 *   tCenter                  composed UV at the pivot
 * All plane distances here are editor units (100 = 1 m) so grid sizes apply directly.
 *
 * Every op returns a NEW layer; the caller decides where to store it. Rotation and scale keep the
 * pivot fixed on screen. Exact when the layer scale is uniform; with a non-uniform scale a rotation
 * can only be stored as a rotation layer, which is the representation limit of the data model.
 */

import { normalizeActorUv } from '../geometry/uvMapping.js';

const DEG = Math.PI / 180;

/** Smallest allowed layer scale (0 would collapse the texture; normalizeActorUv turns 0 into 1). */
export const UV_MIN_SCALE = 0.01;
/** Distance (editor units) under which a rotate/scale drag start counts as "on the pivot". */
export const UV_MIN_PIVOT_RADIUS = 25;

const IDENTITY = [[1, 0], [0, 1]];

export function mat2Apply(m, v) {
  return [m[0][0] * v[0] + m[0][1] * v[1], m[1][0] * v[0] + m[1][1] * v[1]];
}

export function mat2Det(m) {
  return m[0][0] * m[1][1] - m[0][1] * m[1][0];
}

export function mat2Inverse(m) {
  const det = mat2Det(m);
  if (!Number.isFinite(det) || Math.abs(det) < 1e-12) return null;
  return [
    [m[1][1] / det, -m[0][1] / det],
    [-m[1][0] / det, m[0][0] / det],
  ];
}

/** Linear part of a layer: R(rotation) * S. */
export function layerMatrix(layer) {
  const rad = (Number(layer.rotation) || 0) * DEG;
  const c = Math.cos(rad);
  const s = Math.sin(rad);
  return [
    [c * layer.scale.x, -s * layer.scale.y],
    [s * layer.scale.x, c * layer.scale.y],
  ];
}

export function applyLayer(layer, p) {
  const m = mat2Apply(layerMatrix(layer), p);
  return [m[0] + layer.offset.x, m[1] + layer.offset.y];
}

/** Layer input that produces output `t`. Null when the layer cannot be inverted. */
export function invertLayer(layer, t) {
  const inv = mat2Inverse(layerMatrix(layer));
  if (!inv) return null;
  return mat2Apply(inv, [t[0] - layer.offset.x, t[1] - layer.offset.y]);
}

const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** Plane coordinates (editor units) of a world point (metres) in the frame's (e1, e2) basis. */
export function planeCoords(frame, point) {
  const d = [point[0] - frame.origin[0], point[1] - frame.origin[1], point[2] - frame.origin[2]];
  return [dot3(d, frame.e1) * 100, dot3(d, frame.e2) * 100];
}

/** Intersect a ray with the frame's plane. Returns world metres or null when parallel / behind. */
export function intersectRayWithFrame(frame, rayOrigin, rayDir) {
  const denom = dot3(rayDir, frame.normal);
  if (Math.abs(denom) < 1e-9) return null;
  const toPlane = [
    frame.origin[0] - rayOrigin[0],
    frame.origin[1] - rayOrigin[1],
    frame.origin[2] - rayOrigin[2],
  ];
  const t = dot3(toPlane, frame.normal) / denom;
  if (!Number.isFinite(t)) return null;
  return [
    rayOrigin[0] + rayDir[0] * t,
    rayOrigin[1] + rayDir[1] * t,
    rayOrigin[2] + rayDir[2] * t,
  ];
}

/**
 * Collect what every op needs for one edit target.
 * @param {{ frame: object, target: 'face'|'object', actorUv: object, faceUv: object }} args
 *   faceUv is the resolved per-surface override (identity when none).
 * @returns {{ target: string, layer: object, G: number[][], J: number[][], h: number,
 *             uc: number[], wc: number[], pivot: number[] } | null}
 */
export function buildEditBasis({ frame, target, actorUv, faceUv }) {
  if (!frame?.J) return null;
  const A = normalizeActorUv(actorUv);
  const F = normalizeActorUv(faceUv);
  const tc = frame.tCenter;
  const ac = invertLayer(F, tc);
  if (!ac) return null;
  const h = mat2Det(frame.J) < 0 ? -1 : 1;
  const pivot = planeCoords(frame, frame.center);
  if (target === 'object') {
    const pc = invertLayer(A, ac);
    if (!pc) return null;
    return { target, layer: A, G: layerMatrix(F), J: frame.J, h, uc: pc, wc: ac, pivot };
  }
  return { target: 'face', layer: F, G: IDENTITY, J: frame.J, h, uc: ac, wc: tc, pivot };
}

const round = (n, places) => {
  const f = 10 ** places;
  const out = Math.round(n * f) / f;
  return Object.is(out, -0) ? 0 : out;
};

/** Trim float noise so saved levels stay readable. */
export function roundLayer(layer) {
  return {
    scale: {
      x: Math.max(UV_MIN_SCALE, round(layer.scale.x, 4)),
      y: Math.max(UV_MIN_SCALE, round(layer.scale.y, 4)),
    },
    offset: { x: round(layer.offset.x, 5), y: round(layer.offset.y, 5) },
    rotation: round(layer.rotation, 3),
  };
}

/** Same layer with a new scale / rotation whose offset keeps the pivot where it was. */
function pivotLayer(basis, scale, rotation) {
  // Round scale and rotation first, so the offset is solved for the values that are actually saved.
  const next = roundLayer({ scale, rotation, offset: { x: 0, y: 0 } });
  const m = mat2Apply(layerMatrix(next), basis.uc);
  return roundLayer({
    ...next,
    offset: { x: basis.wc[0] - m[0], y: basis.wc[1] - m[1] },
  });
}

/**
 * Slide the texture by `d` (editor units on the face, content direction).
 * Scrolling is exact for any layer: the picture moves `d` on the face.
 */
export function scrollLayer(basis, d) {
  const inv = mat2Inverse(basis.G);
  if (!inv) return roundLayer(basis.layer);
  const dt = mat2Apply(basis.J, d);
  const dl = mat2Apply(inv, dt);
  return roundLayer({
    ...basis.layer,
    offset: { x: basis.layer.offset.x - dl[0], y: basis.layer.offset.y - dl[1] },
  });
}

/** Rotate the picture `degrees` counter-clockwise as seen by the viewer, about the pivot. */
export function rotateLayer(basis, degrees) {
  const rotation = basis.layer.rotation - basis.h * degrees;
  return pivotLayer(basis, { ...basis.layer.scale }, rotation);
}

/** Mean of the two scale axes: the single number scale steps are added to. */
export function meanScale(layer) {
  return (layer.scale.x + layer.scale.y) / 2;
}

/**
 * Change the layer scale by adding `delta` to its mean scale, keeping the x/y ratio.
 * A larger scale means more tiles, so the picture gets smaller; the pivot stays put.
 */
export function scaleLayerByDelta(basis, delta) {
  const mean = meanScale(basis.layer);
  const nextMean = Math.max(UV_MIN_SCALE, mean + delta);
  const k = nextMean / mean;
  return pivotLayer(
    basis,
    { x: basis.layer.scale.x * k, y: basis.layer.scale.y * k },
    basis.layer.rotation,
  );
}

/** Make the picture `factor` times bigger on the face (factor > 1 = bigger), about the pivot. */
export function scaleLayerByFactor(basis, factor, { step = 0 } = {}) {
  const safe = Math.max(1e-3, factor);
  const mean = meanScale(basis.layer);
  let delta = mean / safe - mean;
  if (step > 0) delta = Math.round(delta / step) * step;
  return scaleLayerByDelta(basis, delta);
}

/** Round each component to a multiple of `step` (no-op for step <= 0). */
export function snapVec2(v, step) {
  if (!(step > 0)) return [v[0], v[1]];
  return [Math.round(v[0] / step) * step, Math.round(v[1] / step) * step];
}

export function snapNumber(n, step) {
  if (!(step > 0)) return n;
  return Math.round(n / step) * step;
}

/** Counter-clockwise angle (degrees) that takes direction a onto direction b. */
export function signedAngleDegrees(a, b) {
  const cross = a[0] * b[1] - a[1] * b[0];
  const dot = a[0] * b[0] + a[1] * b[1];
  if (Math.abs(cross) < 1e-12 && Math.abs(dot) < 1e-12) return 0;
  return Math.atan2(cross, dot) / DEG;
}

/**
 * Mouse drag -> new layer. `start` and `current` are plane coordinates of the pointer.
 * @param {object} basis from buildEditBasis
 * @param {'move'|'rotate'|'scale'} mode
 * @param {{ start: number[], current: number[], snap: boolean, grid: number,
 *           rotationStep: number, scaleStep: number }} drag
 */
export function dragLayer(basis, mode, drag) {
  const { start, current, snap } = drag;
  if (mode === 'rotate') {
    const a = [start[0] - basis.pivot[0], start[1] - basis.pivot[1]];
    const b = [current[0] - basis.pivot[0], current[1] - basis.pivot[1]];
    let deg = signedAngleDegrees(a, b);
    if (snap) deg = snapNumber(deg, drag.rotationStep);
    return rotateLayer(basis, deg);
  }
  if (mode === 'scale') {
    const r0 = Math.max(Math.hypot(start[0] - basis.pivot[0], start[1] - basis.pivot[1]), UV_MIN_PIVOT_RADIUS);
    const r1 = Math.hypot(current[0] - basis.pivot[0], current[1] - basis.pivot[1]);
    return scaleLayerByFactor(basis, r1 / r0, { step: snap ? drag.scaleStep : 0 });
  }
  const d = [current[0] - start[0], current[1] - start[1]];
  return scrollLayer(basis, snap ? snapVec2(d, drag.grid) : d);
}

/**
 * Step sizes for an arrow press. Snap on: one full grid / rotation / scale step, Shift = a tenth.
 * Snap off: always a tenth, so arrows stay precise without the grid.
 */
export function nudgeSteps({ gridSize, snap, rotationStep, scaleStep }, fine) {
  const factor = snap && !fine ? 1 : 0.1;
  return {
    scroll: (Number(gridSize) > 0 ? Number(gridSize) : 25) * factor,
    rotate: (Number(rotationStep) > 0 ? Number(rotationStep) : 5) * factor,
    scale: (Number(scaleStep) > 0 ? Number(scaleStep) : 0.1) * factor,
  };
}

/**
 * Which way an arrow key moves the picture on the face, in plane (e1, e2) units.
 * The face axis that best matches screen-right is used for Left/Right and the other for Up/Down,
 * so a press always moves the picture along a face axis in the direction you see.
 * @param {{ e1: number[], e2: number[] }} frame
 * @param {{ right: number[], up: number[] }} camera world-space screen axes
 * @param {'ArrowLeft'|'ArrowRight'|'ArrowUp'|'ArrowDown'} key
 * @returns {number[]} unit plane direction, e.g. [1, 0]
 */
export function arrowPlaneDirection(frame, camera, key) {
  const r = [dot3(camera.right, frame.e1), dot3(camera.right, frame.e2)];
  const u = [dot3(camera.up, frame.e1), dot3(camera.up, frame.e2)];
  const horizontalAxis = Math.abs(r[0]) >= Math.abs(r[1]) ? 0 : 1;
  const verticalAxis = 1 - horizontalAxis;
  const sign = (n) => (n < 0 ? -1 : 1);
  const dir = [0, 0];
  if (key === 'ArrowRight' || key === 'ArrowLeft') {
    dir[horizontalAxis] = sign(r[horizontalAxis]) * (key === 'ArrowRight' ? 1 : -1);
  } else {
    dir[verticalAxis] = sign(u[verticalAxis]) * (key === 'ArrowUp' ? 1 : -1);
  }
  return dir;
}

/**
 * One arrow press -> new layer.
 * Move: slide the picture one step toward the arrow. Rotate: Right/Up = clockwise, Left/Down =
 * counter-clockwise. Scale: Up/Right = picture bigger, Down/Left = smaller.
 */
export function nudgeLayer(basis, frame, camera, mode, key, steps) {
  if (mode === 'rotate') {
    const clockwise = key === 'ArrowRight' || key === 'ArrowUp';
    return rotateLayer(basis, clockwise ? -steps.rotate : steps.rotate);
  }
  if (mode === 'scale') {
    const bigger = key === 'ArrowRight' || key === 'ArrowUp';
    // Bigger picture = fewer tiles = smaller layer scale.
    return scaleLayerByDelta(basis, bigger ? -steps.scale : steps.scale);
  }
  const dir = arrowPlaneDirection(frame, camera, key);
  return scrollLayer(basis, [dir[0] * steps.scroll, dir[1] * steps.scroll]);
}
