/**
 * Parametric freestanding arch mesh + collider helpers (editor units).
 * Local: X width, Y up, Z depth. Actor origin = AABB center.
 */

import * as THREE from 'three';
import { toMeters } from '../core/units.js';
import { getArchLocalLayout, sampleArchProfileY } from '../geometry/archLayout.js';
import {
  TEXTURE_TILE_EDITOR_UNITS,
  applyFaceUvsToGeometry,
  mapDensityUvArray,
} from '../geometry/uvMapping.js';
import { ARCH_SURFACE_IDS } from '../geometry/surfaces.js';
import { regroupTrianglesBySurface } from './surfaceGeometry.js';

const TILE = TEXTURE_TILE_EDITOR_UNITS;

// Pure layout/collider helpers live in geometry/ (engine-neutral); re-exported for callers.
export {
  getArchAabbSize,
  getArchColliderSolids,
  getArchLocalLayout,
  sampleArchProfileY,
  sampleGothicArchY,
  sampleRomanArchY,
} from '../geometry/archLayout.js';

/**
 * Build continuous arch mesh with open passage (meters).
 * Rectangular outer envelope with a procedurally arched inner hole.
 */
export function createArchGeometry(arch) {
  const L = getArchLocalLayout(arch);

  // Shape must be in meters (same as ExtrudeGeometry depth) — not editor units.
  const shape = new THREE.Shape();
  // Outer rectangle (CCW in XY)
  shape.moveTo(toMeters(-L.halfOuterW), toMeters(L.yBottom));
  shape.lineTo(toMeters(L.halfOuterW), toMeters(L.yBottom));
  shape.lineTo(toMeters(L.halfOuterW), toMeters(L.topY));
  shape.lineTo(toMeters(-L.halfOuterW), toMeters(L.topY));
  shape.lineTo(toMeters(-L.halfOuterW), toMeters(L.yBottom));

  // Passage hole — THREE expects opposite winding
  const hole = new THREE.Path();
  hole.moveTo(toMeters(-L.halfInnerW), toMeters(L.yBottom));
  hole.lineTo(toMeters(-L.halfInnerW), toMeters(L.springY));
  for (let i = 0; i <= L.res; i += 1) {
    const t = -1 + (i / L.res) * 2;
    const x = t * L.halfInnerW;
    const y = L.springY + sampleArchProfileY(x, L.halfInnerW, L.archRise, L.archType);
    hole.lineTo(toMeters(x), toMeters(y));
  }
  hole.lineTo(toMeters(L.halfInnerW), toMeters(L.springY));
  hole.lineTo(toMeters(L.halfInnerW), toMeters(L.yBottom));
  hole.lineTo(toMeters(-L.halfInnerW), toMeters(L.yBottom));
  shape.holes.push(hole);

  const extrude = new THREE.ExtrudeGeometry(shape, {
    depth: toMeters(L.depth),
    bevelEnabled: false,
    curveSegments: L.res,
    steps: 1,
  });
  extrude.translate(0, 0, -toMeters(L.depth) * 0.5);

  const pos = extrude.attributes.position;
  const densityUv = [];
  for (let i = 0; i < pos.count; i += 1) {
    const xEu = pos.getX(i) * 100;
    const yEu = pos.getY(i) * 100;
    const zEu = pos.getZ(i) * 100;
    if (Math.abs(Math.abs(zEu) - L.halfD) < L.depth * 0.35) {
      densityUv.push(xEu / TILE, yEu / TILE);
    } else {
      densityUv.push(xEu / TILE, zEu / TILE);
    }
  }
  const uvs = mapDensityUvArray(densityUv, arch?.uv);
  extrude.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  // Indexed extrusions → triangle soup so surface groups stay stable.
  const geom = extrude.index ? extrude.toNonIndexed() : extrude;
  if (geom !== extrude) extrude.dispose();
  geom.computeVertexNormals();
  const halfD = toMeters(L.halfD);
  const halfInner = toMeters(L.halfInnerW);
  regroupTrianglesBySurface(geom, ARCH_SURFACE_IDS, (i0, i1, i2, getPos) => {
    const a = getPos(i0);
    const b = getPos(i1);
    const c = getPos(i2);
    const cx = (a[0] + b[0] + c[0]) / 3;
    const cy = (a[1] + b[1] + c[1]) / 3;
    const cz = (a[2] + b[2] + c[2]) / 3;
    const e1x = b[0] - a[0];
    const e1y = b[1] - a[1];
    const e1z = b[2] - a[2];
    const e2x = c[0] - a[0];
    const e2y = c[1] - a[1];
    const e2z = c[2] - a[2];
    let nx = e1y * e2z - e1z * e2y;
    let ny = e1z * e2x - e1x * e2z;
    let nz = e1x * e2y - e1y * e2x;
    const len = Math.hypot(nx, ny, nz) || 1;
    nx /= len; ny /= len; nz /= len;
    if (Math.abs(nz) > 0.7) return nz > 0 ? 'front' : 'back';
    if (ny > 0.7) return 'top';
    if (ny < -0.7) return 'bottom';
    const distFromAxis = Math.abs(cx);
    if (distFromAxis < halfInner * 1.05 && Math.abs(cz) < halfD * 0.95) {
      return 'passage';
    }
    void cy;
    return 'outer';
  });
  applyFaceUvsToGeometry(geom, arch?.faceUVs, {
    scheme: 'grouped',
    surfaceIds: geom.userData.surfaceIds,
  });
  return geom;
}
