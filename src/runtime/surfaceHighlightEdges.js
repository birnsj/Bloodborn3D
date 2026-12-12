/**
 * Build LineSegments geometry for the outer edges of one selected surface
 * (semantic face), using triangle ranges — not "every group with this material index".
 */

import { BufferAttribute, BufferGeometry } from 'three';
import { surfaceTriangleRanges } from './uvFrame.js';

/**
 * @param {import('three').BufferGeometry} geometry
 * @param {Array<[number, number]>} triangleRanges [startTri, endTri) inclusive-exclusive
 * @returns {BufferGeometry|null}
 */
export function buildSurfaceFaceEdgeGeometryFromRanges(geometry, triangleRanges) {
  if (!geometry?.attributes?.position) return null;
  if (!Array.isArray(triangleRanges) || !triangleRanges.length) return null;

  const pos = geometry.attributes.position;
  const index = geometry.index;
  /** @type {Map<string, { a: number, b: number, count: number }>} */
  const edgeCounts = new Map();

  const addEdge = (i0, i1) => {
    const lo = i0 < i1 ? i0 : i1;
    const hi = i0 < i1 ? i1 : i0;
    const key = `${lo}|${hi}`;
    const prev = edgeCounts.get(key);
    if (prev) prev.count += 1;
    else edgeCounts.set(key, { a: lo, b: hi, count: 1 });
  };

  for (const range of triangleRanges) {
    const startTri = range[0] | 0;
    const endTri = range[1] | 0;
    for (let tri = startTri; tri < endTri; tri += 1) {
      let a;
      let b;
      let c;
      if (index) {
        a = index.getX(tri * 3);
        b = index.getX(tri * 3 + 1);
        c = index.getX(tri * 3 + 2);
      } else {
        a = tri * 3;
        b = tri * 3 + 1;
        c = tri * 3 + 2;
      }
      addEdge(a, b);
      addEdge(b, c);
      addEdge(c, a);
    }
  }

  const verts = [];
  for (const { a, b, count } of edgeCounts.values()) {
    // Boundary of this face only — skip shared interior triangulation edges.
    if (count !== 1) continue;
    verts.push(
      pos.getX(a), pos.getY(a), pos.getZ(a),
      pos.getX(b), pos.getY(b), pos.getZ(b),
    );
  }
  if (!verts.length) return null;

  const geo = new BufferGeometry();
  geo.setAttribute('position', new BufferAttribute(new Float32Array(verts), 3));
  return geo;
}

/**
 * Outline edges for one surfaceId on a live mesh (box or grouped).
 * @param {import('three').Mesh} mesh
 * @param {string} surfaceId
 * @returns {BufferGeometry|null}
 */
export function buildSurfaceFaceEdgeGeometry(mesh, surfaceId) {
  if (!mesh?.geometry || !surfaceId) return null;
  const ranges = surfaceTriangleRanges(mesh, surfaceId);
  return buildSurfaceFaceEdgeGeometryFromRanges(mesh.geometry, ranges);
}
