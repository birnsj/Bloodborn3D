/**
 * Parametric curved wall mesh + collider helpers (editor units).
 * Local space: circle center at origin XZ; Y = 0 at wall mid-height.
 */

import * as THREE from 'three';
import { toMeters } from '../core/units.js';
import { curvedWallDims as dims, isClosedCurvedWall } from '../geometry/curvedWallLayout.js';
import { TEXTURE_TILE_EDITOR_UNITS, mapDensityUvArray } from '../geometry/uvMapping.js';
import { CURVED_WALL_SURFACE_IDS } from '../geometry/surfaces.js';
import { applySurfaceGroups } from './surfaceGeometry.js';

const TILE = TEXTURE_TILE_EDITOR_UNITS;

// Layout / endpoint / collider helpers live in geometry/ (engine-neutral); re-exported for callers.
export {
  getCurvedWallAabbSize,
  getCurvedWallArcLength,
  getCurvedWallColliderSolids,
  getCurvedWallLocalEndpoints,
  isClosedCurvedWall,
} from '../geometry/curvedWallLayout.js';

function pushTri(pos, uv, a, b, c, ua, ub, uc) {
  pos.push(toMeters(a.x), toMeters(a.y), toMeters(a.z));
  pos.push(toMeters(b.x), toMeters(b.y), toMeters(b.z));
  pos.push(toMeters(c.x), toMeters(c.y), toMeters(c.z));
  uv.push(ua[0], ua[1], ub[0], ub[1], uc[0], uc[1]);
}

/**
 * Continuous curved wall BufferGeometry (meters) with world-aligned UV density.
 * U runs along arc length; V runs vertically — independent of radius/sweep.
 */
export function createCurvedWallGeometry(wall) {
  const d = dims(wall);
  const n = Math.max(4, d.res);
  const closed = isClosedCurvedWall(wall);

  const buckets = Object.fromEntries(
    CURVED_WALL_SURFACE_IDS.map((id) => [id, { pos: [], uv: [] }]),
  );
  const push = (surface, a, b, c, ua, ub, uc) => {
    pushTri(buckets[surface].pos, buckets[surface].uv, a, b, c, ua, ub, uc);
  };

  const point = (r, a, y) => ({
    x: Math.cos(a) * r,
    y,
    z: Math.sin(a) * r,
  });

  const arcLen = d.radius * d.sweepRad;

  for (let i = 0; i < n; i += 1) {
    const t0 = i / n;
    const t1 = (i + 1) / n;
    const a0 = d.startRad + d.sign * d.sweepRad * t0;
    const a1 = d.startRad + d.sign * d.sweepRad * t1;
    const u0 = (t0 * arcLen) / TILE;
    const u1 = (t1 * arcLen) / TILE;
    const vBottom = d.y0 / TILE;
    const vTop = d.y1 / TILE;

    const oi00 = point(d.outerR, a0, d.y0);
    const oi01 = point(d.outerR, a0, d.y1);
    const oi10 = point(d.outerR, a1, d.y0);
    const oi11 = point(d.outerR, a1, d.y1);
    const ii00 = point(d.innerR, a0, d.y0);
    const ii01 = point(d.innerR, a0, d.y1);
    const ii10 = point(d.innerR, a1, d.y0);
    const ii11 = point(d.innerR, a1, d.y1);

    push('outer', oi00, oi10, oi11, [u0, vBottom], [u1, vBottom], [u1, vTop]);
    push('outer', oi00, oi11, oi01, [u0, vBottom], [u1, vTop], [u0, vTop]);
    push('inner', ii00, ii11, ii10, [u0, vBottom], [u1, vTop], [u1, vBottom]);
    push('inner', ii00, ii01, ii11, [u0, vBottom], [u0, vTop], [u1, vTop]);
    push('top', oi01, oi11, ii11, [u0, 0], [u1, 0], [u1, d.thickness / TILE]);
    push('top', oi01, ii11, ii01, [u0, 0], [u1, d.thickness / TILE], [u0, d.thickness / TILE]);
    push('bottom', oi00, ii10, oi10, [u0, 0], [u1, d.thickness / TILE], [u1, 0]);
    push('bottom', oi00, ii00, ii10, [u0, 0], [u0, d.thickness / TILE], [u1, d.thickness / TILE]);
  }

  if (!closed) {
    const aS = d.startRad;
    const o0 = point(d.outerR, aS, d.y0);
    const o1 = point(d.outerR, aS, d.y1);
    const i0 = point(d.innerR, aS, d.y0);
    const i1 = point(d.innerR, aS, d.y1);
    const uCap = 0;
    push('startCap', o0, i0, i1, [uCap, d.y0 / TILE], [uCap + d.thickness / TILE, d.y0 / TILE], [uCap + d.thickness / TILE, d.y1 / TILE]);
    push('startCap', o0, i1, o1, [uCap, d.y0 / TILE], [uCap + d.thickness / TILE, d.y1 / TILE], [uCap, d.y1 / TILE]);
    const aE = d.startRad + d.sign * d.sweepRad;
    const eo0 = point(d.outerR, aE, d.y0);
    const eo1 = point(d.outerR, aE, d.y1);
    const ei0 = point(d.innerR, aE, d.y0);
    const ei1 = point(d.innerR, aE, d.y1);
    const uE = arcLen / TILE;
    push('endCap', eo0, ei1, ei0, [uE, d.y0 / TILE], [uE + d.thickness / TILE, d.y1 / TILE], [uE + d.thickness / TILE, d.y0 / TILE]);
    push('endCap', eo0, eo1, ei1, [uE, d.y0 / TILE], [uE, d.y1 / TILE], [uE + d.thickness / TILE, d.y1 / TILE]);
  }

  const pos = [];
  const densityUv = [];
  const batches = [];
  for (const sid of CURVED_WALL_SURFACE_IDS) {
    const b = buckets[sid];
    if (!b.pos.length) continue;
    pos.push(...b.pos);
    densityUv.push(...b.uv);
    batches.push({ surfaceId: sid, triCount: b.pos.length / 9 });
  }

  const surfacePerVert = [];
  for (const b of batches) {
    for (let i = 0; i < b.triCount * 3; i += 1) surfacePerVert.push(b.surfaceId);
  }
  const uvs = mapDensityUvArray(densityUv, wall?.uv, wall?.faceUVs, surfacePerVert);
  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geom.userData.surfaceIds = applySurfaceGroups(geom, batches);
  geom.computeVertexNormals();
  return geom;
}
