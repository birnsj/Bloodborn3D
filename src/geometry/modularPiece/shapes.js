/**
 * Modular piece shape catalog: parameters, defaults, validation and exact dimensions.
 * Engine-neutral. All lengths are editor units (100 eu = 1 m).
 * Every shape's local origin is the bottom-center of its axis-aligned bounds.
 */

import { canonicalizeGeometry, geometryBounds, normalizeGeometry } from '../convexBrush.js';
import { validateGeometry } from '../validate.js';
import { sampleArchProfileY } from '../archLayout.js';

export const MODULAR_SHAPES = Object.freeze([
  'box', 'cylinder', 'sphere', 'cone', 'wedge', 'ramp', 'arch', 'corner', 'custom',
]);

export const SHAPE_LABELS = Object.freeze({
  box: 'Box',
  cylinder: 'Cylinder',
  sphere: 'Sphere',
  cone: 'Cone',
  wedge: 'Wedge',
  ramp: 'Ramp',
  arch: 'Arch',
  corner: 'Corner',
  custom: 'Custom',
});

export const ARCH_PROFILE_TYPES = Object.freeze(['roman', 'gothic']);

export const MAX_PIECE_DIMENSION = 100000;

const length = (key, label, title, fallback) => ({
  key, label, title, kind: 'length', fallback,
});

const segments = (min, max, step, fallback, title = 'Curve segments') => ({
  key: 'segments', label: 'Seg', title, kind: 'segments', min, max, step, fallback,
});

export const SHAPE_PARAM_FIELDS = Object.freeze({
  box: [
    length('width', 'W', 'Width (X)', 128),
    length('height', 'H', 'Height (Y)', 128),
    length('depth', 'D', 'Depth (Z)', 128),
  ],
  cylinder: [
    length('radius', 'R', 'Radius', 64),
    length('height', 'H', 'Height (Y)', 128),
    segments(8, 64, 4, 32),
  ],
  // Cube-sphere patches need an even count per edge for exact bounds, hence steps of 8.
  sphere: [
    length('radius', 'R', 'Radius', 64),
    segments(8, 64, 8, 32),
  ],
  cone: [
    length('radius', 'R', 'Base radius', 64),
    length('height', 'H', 'Height (Y)', 128),
    segments(8, 64, 4, 32),
  ],
  wedge: [
    length('width', 'W', 'Width (X leg)', 128),
    length('height', 'H', 'Height (Y)', 128),
    length('depth', 'D', 'Depth (Z leg)', 128),
  ],
  ramp: [
    length('width', 'W', 'Width (X)', 128),
    length('rise', 'Rise', 'Rise (Y)', 128),
    length('length', 'L', 'Length / run (Z)', 256),
  ],
  arch: [
    length('width', 'W', 'Outer width (X)', 256),
    length('height', 'H', 'Outer height (Y)', 256),
    length('depth', 'D', 'Depth (Z)', 32),
    length('thickness', 'T', 'Leg and crown thickness', 32),
    length('rise', 'Rise', 'Curve rise above the spring line', 96),
    { key: 'archType', label: 'Type', title: 'Arch profile', kind: 'choice', choices: ARCH_PROFILE_TYPES, fallback: 'roman' },
    segments(4, 64, 4, 16),
  ],
  corner: [
    length('legA', 'A', 'Leg A length (X)', 256),
    length('height', 'H', 'Height (Y)', 256),
    length('legB', 'B', 'Leg B length (Z)', 256),
    length('thickness', 'T', 'Wall thickness', 32),
  ],
  custom: [],
});

export function normalizeShape(raw) {
  const v = String(raw || '').toLowerCase();
  return MODULAR_SHAPES.includes(v) ? v : 'box';
}

/** Move custom geometry so its origin is the bottom-center of its bounds. */
export function recenterGeometry(geometry) {
  const normalized = normalizeGeometry(geometry);
  if (!normalized || !normalized.vertices.length) return null;
  const { min, max } = geometryBounds(normalized);
  const shift = [(min[0] + max[0]) / 2, min[1], (min[2] + max[2]) / 2];
  return canonicalizeGeometry({
    ...normalized,
    vertices: normalized.vertices.map((v) => ({
      id: v.id,
      p: [v.p[0] - shift[0], v.p[1] - shift[1], v.p[2] - shift[2]],
    })),
  });
}

function snapSegments(value, field) {
  const n = Number(value);
  if (!Number.isFinite(n)) return field.fallback;
  const clamped = Math.min(field.max, Math.max(field.min, n));
  return Math.round(clamped / field.step) * field.step;
}

/**
 * Fill defaults and canonical types. Lengths are rounded to whole units but never
 * clamped: an out-of-range length stays visible so validation can reject it.
 */
export function normalizeShapeParams(shape, raw = {}) {
  const key = normalizeShape(shape);
  if (key === 'custom') {
    return { geometry: recenterGeometry(raw?.geometry) };
  }
  const out = {};
  for (const field of SHAPE_PARAM_FIELDS[key]) {
    const value = raw?.[field.key];
    if (field.kind === 'segments') {
      out[field.key] = value == null ? field.fallback : snapSegments(value, field);
    } else if (field.kind === 'choice') {
      out[field.key] = field.choices.includes(value) ? value : field.fallback;
    } else {
      const n = value == null || value === '' ? field.fallback : Number(value);
      out[field.key] = Number.isFinite(n) ? Math.round(n) : field.fallback;
    }
  }
  return out;
}

export function archOpeningHalfWidth(params) {
  return (params.width - params.thickness * 2) / 2;
}

/** Allowed rise range for the current arch width / height / thickness, or null. */
export function archRiseRange(params) {
  const halfWidth = archOpeningHalfWidth(params);
  const headroom = params.height - params.thickness - 1;
  if (halfWidth < 0.5 || headroom < 1) return null;
  if (params.archType === 'gothic') {
    const min = Math.ceil(halfWidth);
    return min <= headroom ? { min, max: headroom } : null;
  }
  const max = Math.min(Math.floor(halfWidth), headroom);
  return max >= 1 ? { min: 1, max } : null;
}

/** Editor convenience: pull the arch rise back into range after another field changes. */
export function fitDependentParams(shape, params) {
  if (shape !== 'arch') return params;
  const range = archRiseRange(params);
  if (!range) return params;
  const rise = Math.min(range.max, Math.max(range.min, params.rise));
  return rise === params.rise ? params : { ...params, rise };
}

/** Interior curve points of the arch opening, left spring point to right spring point. */
export function archOpeningProfile(params) {
  const halfWidth = archOpeningHalfWidth(params);
  const springY = params.height - params.thickness - params.rise;
  const n = params.segments;
  const points = [];
  for (let i = 0; i <= n; i += 1) {
    // Cosine spacing: even spacing in x leaves long facets where the curve turns vertical.
    const x = -halfWidth * Math.cos((Math.PI * i) / n);
    const rise = i === 0 || i === n
      ? 0
      : sampleArchProfileY(x, halfWidth, params.rise, params.archType);
    points.push([x, springY + rise]);
  }
  return { halfWidth, springY, points };
}

/**
 * @returns {Array<{ field: string|null, message: string }>} empty when buildable
 */
export function validateShapeParams(shape, params) {
  const errors = [];
  if (!MODULAR_SHAPES.includes(shape)) {
    return [{ field: 'shape', message: `Unsupported shape "${shape}".` }];
  }
  if (shape === 'custom') {
    if (!params?.geometry) {
      return [{ field: 'geometry', message: 'Capture a convex brush to define this piece.' }];
    }
    const checked = validateGeometry(params.geometry);
    return checked.ok ? [] : [{ field: 'geometry', message: checked.message }];
  }
  for (const field of SHAPE_PARAM_FIELDS[shape]) {
    if (field.kind !== 'length') continue;
    const value = params?.[field.key];
    if (!Number.isFinite(value) || value < 1 || value > MAX_PIECE_DIMENSION) {
      errors.push({
        field: field.key,
        message: `${field.title} must be from 1 to ${MAX_PIECE_DIMENSION}.`,
      });
    }
  }
  if (errors.length) return errors;

  if (shape === 'arch') {
    if (params.width - params.thickness * 2 < 1) {
      errors.push({ field: 'thickness', message: 'Thickness leaves no opening; reduce it or widen the arch.' });
    } else {
      const range = archRiseRange(params);
      if (!range) {
        errors.push({
          field: 'height',
          message: 'Height is too small for this opening; increase it or reduce thickness.',
        });
      } else if (params.rise < range.min || params.rise > range.max) {
        errors.push({
          field: 'rise',
          message: `Rise must be from ${range.min} to ${range.max} for this ${params.archType} arch.`,
        });
      }
    }
  }
  if (shape === 'corner') {
    if (params.thickness >= params.legA || params.thickness >= params.legB) {
      errors.push({ field: 'thickness', message: 'Thickness must be smaller than both legs.' });
    }
  }
  return errors;
}

/** Exact axis-aligned size in editor units. */
export function shapeDimensionsEu(shape, params) {
  switch (shape) {
    case 'cylinder':
    case 'cone':
      return { x: params.radius * 2, y: params.height, z: params.radius * 2 };
    case 'sphere':
      return { x: params.radius * 2, y: params.radius * 2, z: params.radius * 2 };
    case 'ramp':
      return { x: params.width, y: params.rise, z: params.length };
    case 'corner':
      return { x: params.legA, y: params.height, z: params.legB };
    case 'custom': {
      if (!params?.geometry) return { x: 0, y: 0, z: 0 };
      const { size } = geometryBounds(params.geometry);
      const round = (n) => Math.round(n * 1e4) / 1e4;
      return { x: round(size[0]), y: round(size[1]), z: round(size[2]) };
    }
    default:
      return { x: params.width, y: params.height, z: params.depth };
  }
}

export function shapeBoundsLocalEu(shape, params) {
  const d = shapeDimensionsEu(shape, params);
  return {
    min: { x: -d.x / 2, y: 0, z: -d.z / 2 },
    max: { x: d.x / 2, y: d.y, z: d.z / 2 },
  };
}
