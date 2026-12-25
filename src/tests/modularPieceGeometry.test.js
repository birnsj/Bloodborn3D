import { describe, expect, it } from 'vitest';
import { buildModularPiece } from '../geometry/modularPiece/meshBuilder.js';
import {
  MODULAR_SHAPES,
  SHAPE_PARAM_FIELDS,
  fitDependentParams,
  normalizeShapeParams,
} from '../geometry/modularPiece/shapes.js';
import { autoPieceName } from '../geometry/modularPiece/naming.js';
import { PYRAMID } from './fixtures/modularPieceGeometry.js';

/** Convex square pyramid brush used as the Custom shape sample. */
const SAMPLES = [
  ['box', { width: 128, height: 256, depth: 32 }],
  ['cylinder', { radius: 64, height: 128 }],
  ['sphere', { radius: 64 }],
  ['cone', { radius: 64, height: 128 }],
  ['wedge', { width: 128, height: 64, depth: 256 }],
  ['ramp', { width: 128, rise: 96, length: 256 }],
  ['arch', { width: 256, height: 256, depth: 32 }],
  ['arch', { width: 128, height: 256, depth: 64, rise: 96, archType: 'gothic' }],
  ['corner', { legA: 256, legB: 128, height: 200, thickness: 32 }],
  ['custom', { geometry: PYRAMID }],
];

function triangles(surface) {
  const out = [];
  for (let v = 0; v < surface.positions.length / 3; v += 3) {
    out.push([0, 1, 2].map((k) => ({
      p: surface.positions.slice((v + k) * 3, (v + k) * 3 + 3),
      uv: surface.uvs.slice((v + k) * 2, (v + k) * 2 + 2),
      n: surface.normals.slice((v + k) * 3, (v + k) * 3 + 3),
    })));
  }
  return out;
}

const dist = (a, b) => Math.hypot(...a.map((v, i) => v - b[i]));
const key = (p) => p.map((v) => Math.round(v * 1000) / 1000 + 0).join(',');

function signedVolume(surfaces) {
  let volume = 0;
  for (const surface of surfaces) {
    for (const [a, b, c] of triangles(surface)) {
      volume += a.p[0] * (b.p[1] * c.p[2] - b.p[2] * c.p[1])
        + a.p[1] * (b.p[2] * c.p[0] - b.p[0] * c.p[2])
        + a.p[2] * (b.p[0] * c.p[1] - b.p[1] * c.p[0]);
    }
  }
  return volume / 6;
}

describe('modular piece geometry', () => {
  it('has a sample for every shape', () => {
    expect(new Set(SAMPLES.map(([shape]) => shape))).toEqual(new Set(MODULAR_SHAPES));
    for (const shape of MODULAR_SHAPES) expect(SHAPE_PARAM_FIELDS[shape]).toBeDefined();
  });

  it.each(SAMPLES)('%s %o fills exactly its stated dimensions from a bottom-center pivot', (shape, params) => {
    const piece = buildModularPiece(shape, params);
    expect(piece.errors).toEqual([]);
    const min = [Infinity, Infinity, Infinity];
    const max = [-Infinity, -Infinity, -Infinity];
    for (const surface of piece.surfaces) {
      surface.positions.forEach((v, i) => {
        min[i % 3] = Math.min(min[i % 3], v);
        max[i % 3] = Math.max(max[i % 3], v);
      });
    }
    const { x, y, z } = piece.dimensionsEu;
    [-x / 2, 0, -z / 2].forEach((v, i) => expect(min[i]).toBeCloseTo(v, 3));
    [x / 2, y, z / 2].forEach((v, i) => expect(max[i]).toBeCloseTo(v, 3));
  });

  it.each(SAMPLES)('%s %o is a closed solid wound outward', (shape, params) => {
    const piece = buildModularPiece(shape, params);
    const edges = new Map();
    for (const surface of piece.surfaces) {
      for (const tri of triangles(surface)) {
        for (let i = 0; i < 3; i += 1) {
          const edge = `${key(tri[i].p)}>${key(tri[(i + 1) % 3].p)}`;
          edges.set(edge, (edges.get(edge) || 0) + 1);
        }
      }
    }
    const open = [...edges].filter(([edge, count]) => {
      const [a, b] = edge.split('>');
      return count !== 1 || edges.get(`${b}>${a}`) !== 1;
    });
    expect(open).toEqual([]);
    expect(signedVolume(piece.surfaces)).toBeGreaterThan(0);
  });

  it.each(SAMPLES)('%s %o never mirrors the texture', (shape, params) => {
    for (const surface of buildModularPiece(shape, params).surfaces) {
      for (const [a, b, c] of triangles(surface)) {
        const area = (b.uv[0] - a.uv[0]) * (c.uv[1] - a.uv[1])
          - (c.uv[0] - a.uv[0]) * (b.uv[1] - a.uv[1]);
        expect(area).toBeGreaterThan(0);
      }
    }
  });

  it('keeps UV lengths physical on every flat face (1 UV unit = 100 eu)', () => {
    const flat = SAMPLES.filter(([shape]) => !['sphere', 'arch'].includes(shape));
    for (const [shape, params] of flat) {
      for (const surface of buildModularPiece(shape, params).surfaces) {
        if (surface.id === 'side') continue;
        for (const tri of triangles(surface)) {
          for (let i = 0; i < 3; i += 1) {
            const a = tri[i];
            const b = tri[(i + 1) % 3];
            expect(dist(a.uv, b.uv) * 100).toBeCloseTo(dist(a.p, b.p), 2);
          }
        }
      }
    }
    for (const surface of buildModularPiece('arch', SAMPLES[6][1]).surfaces) {
      for (const tri of triangles(surface)) {
        expect(dist(tri[0].uv, tri[1].uv) * 100).toBeCloseTo(dist(tri[0].p, tri[1].p), 2);
      }
    }
  });

  it('wraps cylinder sides by true arc length', () => {
    const r = 64;
    const [side] = buildModularPiece('cylinder', { radius: r, height: 128 }).surfaces;
    const us = side.uvs.filter((_, i) => i % 2 === 0);
    expect(Math.min(...us)).toBeCloseTo(0, 6);
    expect(Math.max(...us) * 100).toBeCloseTo(2 * Math.PI * r, 4);
    const vs = side.uvs.filter((_, i) => i % 2 === 1);
    expect(Math.max(...vs) * 100).toBeCloseTo(128, 6);
  });

  it('unrolls cone sides without stretching the slant', () => {
    const [side] = buildModularPiece('cone', { radius: 64, height: 128 }).surfaces;
    const slant = Math.hypot(64, 128);
    for (const [a, b, apex] of triangles(side)) {
      // Winding may reorder corners, so find the apex by height.
      const corners = [a, b, apex];
      const tip = corners.find((c) => c.p[1] === 128);
      for (const base of corners.filter((c) => c !== tip)) {
        expect(dist(tip.uv, base.uv) * 100).toBeCloseTo(slant, 3);
      }
    }
  });

  it('keeps sphere grid stretch bounded', () => {
    const r = 128;
    let lowest = Infinity;
    let highest = 0;
    for (const surface of buildModularPiece('sphere', { radius: r, segments: 32 }).surfaces) {
      for (const tri of triangles(surface)) {
        for (let i = 0; i < 3; i += 1) {
          const a = tri[i];
          const b = tri[(i + 1) % 3];
          const cos = Math.min(1, Math.max(-1, a.n.reduce((s, v, k) => s + v * b.n[k], 0)));
          const ratio = (dist(a.uv, b.uv) * 100) / (r * Math.acos(cos));
          lowest = Math.min(lowest, ratio);
          highest = Math.max(highest, ratio);
        }
      }
    }
    expect(lowest).toBeGreaterThan(0.65);
    expect(highest).toBeLessThan(1.75);
  });

  it('keeps collision parts inside the bounds, split for concave shapes', () => {
    for (const [shape, params] of SAMPLES) {
      const piece = buildModularPiece(shape, params);
      expect(piece.collisionParts.length).toBeGreaterThan(0);
      const { min, max } = piece.boundsLocalEu;
      for (const part of piece.collisionParts) {
        expect(part.length).toBeGreaterThanOrEqual(4);
        for (const [x, y, z] of part) {
          expect(x).toBeGreaterThanOrEqual(min.x - 1e-3);
          expect(x).toBeLessThanOrEqual(max.x + 1e-3);
          expect(y).toBeGreaterThanOrEqual(min.y - 1e-3);
          expect(y).toBeLessThanOrEqual(max.y + 1e-3);
          expect(z).toBeGreaterThanOrEqual(min.z - 1e-3);
          expect(z).toBeLessThanOrEqual(max.z + 1e-3);
        }
      }
    }
    expect(buildModularPiece('box', {}).collisionParts).toHaveLength(1);
    expect(buildModularPiece('corner', {}).collisionParts).toHaveLength(2);
    expect(buildModularPiece('arch', {}).collisionParts.length).toBeGreaterThan(2);
  });

  it('leaves the arch opening free of collision', () => {
    const piece = buildModularPiece('arch', { width: 256, height: 256, depth: 32 });
    for (const part of piece.collisionParts) {
      const xs = part.map((p) => p[0]);
      const low = Math.min(...part.map((p) => p[1]));
      // Anything reaching the floor must be a leg outside the 192 eu opening.
      if (low === 0) expect(Math.min(...xs) >= 96 || Math.max(...xs) <= -96).toBe(true);
    }
  });

  it('rejects parameters that cannot make a solid', () => {
    const cases = [
      ['box', { width: 0 }],
      ['box', { depth: -4 }],
      ['arch', { width: 64, thickness: 32 }],
      ['arch', { width: 256, rise: 200 }],
      ['arch', { width: 256, rise: 40, archType: 'gothic' }],
      ['corner', { legA: 32, thickness: 32 }],
      ['custom', {}],
    ];
    for (const [shape, params] of cases) {
      const piece = buildModularPiece(shape, params);
      expect(piece.ok, `${shape} ${JSON.stringify(params)}`).toBe(false);
      expect(piece.errors[0].message).toMatch(/\S/);
      expect(piece.surfaces).toEqual([]);
    }
  });

  it('snaps curve segments so bounds stay exact, and can refit a dependent rise', () => {
    expect(normalizeShapeParams('cylinder', { segments: 13 }).segments).toBe(12);
    expect(normalizeShapeParams('sphere', { segments: 12 }).segments).toBe(16);
    expect(normalizeShapeParams('box', { width: '63.6' }).width).toBe(64);
    const narrow = normalizeShapeParams('arch', { width: 128 });
    expect(fitDependentParams('arch', narrow).rise).toBe(32);
    expect(buildModularPiece('arch', fitDependentParams('arch', narrow)).ok).toBe(true);
  });

  it('names pieces from shape and dimensions', () => {
    const name = (shape, params) => autoPieceName(shape, normalizeShapeParams(shape, params));
    expect(name('box', { width: 128, height: 256, depth: 32 })).toBe('Box_128x256x32');
    expect(name('cylinder', { radius: 64, height: 128 })).toBe('Cylinder_R64_H128');
    expect(name('arch', { width: 256, height: 256, depth: 32 })).toBe('Arch_256x256x32');
    expect(name('sphere', { radius: 64 })).toBe('Sphere_R64');
    expect(name('cone', { radius: 32, height: 64 })).toBe('Cone_R32_H64');
    expect(name('ramp', { width: 128, rise: 96, length: 256 })).toBe('Ramp_128x96x256');
    expect(name('wedge', { width: 64, height: 32, depth: 16 })).toBe('Wedge_64x32x16');
    expect(name('corner', { legA: 256, legB: 128, height: 200, thickness: 16 })).toBe('Corner_256x200x128_T16');
    expect(name('custom', { geometry: PYRAMID })).toBe('Custom_160x128x128');
  });
});
