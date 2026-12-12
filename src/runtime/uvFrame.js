/**
 * Face frame for UV editing: reads the live mesh so mouse and arrow edits track what is on screen.
 *
 * For one surface (face) of an actor this returns plain data (see rules/uvEditOps.js):
 *   a plane basis, the face centre, the UV change per editor unit (J) and the UV at the centre.
 * J comes from the UV attribute of one triangle of the face, so it already includes the density UVs,
 * the actor layer, the face layer and the object's world scale, whatever generator built the face.
 * Curved faces are approximated by the triangle nearest the cursor.
 */

import * as THREE from 'three';
import { EDITOR_UNITS_PER_METER } from '../core/units.js';
import { BOX_SURFACE_IDS } from '../geometry/surfaces.js';

const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _c = new THREE.Vector3();
const _n = new THREE.Vector3();
const _tri = new THREE.Triangle();
const _closest = new THREE.Vector3();

/** Pickable, non-overlay meshes that belong to this actor (nested child actors excluded). */
function actorSurfaceMeshes(group, actorId) {
  const meshes = [];
  group.traverse((obj) => {
    if (!obj.isMesh || !obj.geometry) return;
    if (obj.userData.actorId !== actorId) return;
    if (!obj.userData.pickable || obj.userData.editorOnly) return;
    meshes.push(obj);
  });
  return meshes;
}

/** Surface ids a mesh can show. */
export function listMeshSurfaceIds(mesh) {
  if (mesh.userData?.surfaceScheme === 'box') return [...BOX_SURFACE_IDS];
  const ids = mesh.userData?.surfaceIds;
  const groups = mesh.geometry?.groups;
  if (!Array.isArray(ids) || !groups?.length) return [];
  const used = new Set();
  for (const g of groups) {
    const id = ids[g.materialIndex];
    if (id) used.add(id);
  }
  return [...used];
}

/** Triangle index ranges [start, end) that draw `surfaceId` on this mesh. */
export function surfaceTriangleRanges(mesh, surfaceId) {
  if (mesh.userData?.surfaceScheme === 'box') {
    const i = BOX_SURFACE_IDS.indexOf(surfaceId);
    return i < 0 ? [] : [[i * 2, i * 2 + 2]];
  }
  const ids = mesh.userData?.surfaceIds;
  const groups = mesh.geometry?.groups;
  if (!Array.isArray(ids) || !groups?.length) return [];
  const out = [];
  for (const g of groups) {
    if (ids[g.materialIndex] !== surfaceId) continue;
    out.push([(g.start / 3) | 0, ((g.start + g.count) / 3) | 0]);
  }
  return out;
}

function vertexIndex(geometry, tri, k) {
  return geometry.index ? geometry.index.getX(tri * 3 + k) : tri * 3 + k;
}

/** World-space corners (metres) and UVs of one triangle, or null when the mesh has no UVs. */
function readTriangle(mesh, tri) {
  const geom = mesh.geometry;
  const pos = geom.attributes.position;
  const uv = geom.attributes.uv;
  if (!pos || !uv) return null;
  const corners = [_a, _b, _c];
  const uvs = [];
  for (let k = 0; k < 3; k += 1) {
    const vi = vertexIndex(geom, tri, k);
    corners[k].fromBufferAttribute(pos, vi).applyMatrix4(mesh.matrixWorld);
    uvs.push([uv.getX(vi), uv.getY(vi)]);
  }
  return { p: [_a.clone(), _b.clone(), _c.clone()], uv: uvs };
}

function triangleArea(p) {
  _a.copy(p[1]).sub(p[0]);
  _b.copy(p[2]).sub(p[0]);
  return _n.crossVectors(_a, _b).length() / 2;
}

/** Right-handed (e1, e2, normal) basis: e1 horizontal when the face is not a floor / ceiling. */
function planeBasis(normal) {
  const n = normal.clone();
  let e1 = new THREE.Vector3(0, 1, 0).cross(n);
  if (e1.lengthSq() < 0.01) e1 = new THREE.Vector3(1, 0, 0);
  e1.addScaledVector(n, -e1.dot(n)).normalize();
  const e2 = new THREE.Vector3().crossVectors(n, e1).normalize();
  return { e1, e2 };
}

const toArray = (v) => [v.x, v.y, v.z];

/**
 * @param {import('three').Object3D} group actor group (SceneView._actorMeshes entry)
 * @param {{ actorId: string, surfaceId?: string|null, nearPoint?: number[]|null, viewPos?: number[]|null }} opts
 *   nearPoint: world metres, picks the triangle under the cursor. viewPos: camera position, the plane
 *   normal is flipped to face it so "clockwise" matches what the viewer sees.
 * @returns {{ actorId: string, surfaceId: string, origin: number[], normal: number[], e1: number[],
 *             e2: number[], center: number[], J: number[][], tCenter: number[] } | null}
 */
export function computeSurfaceUvFrame(group, { actorId, surfaceId = null, nearPoint = null, viewPos = null }) {
  if (!group) return null;
  group.updateMatrixWorld(true);
  const meshes = actorSurfaceMeshes(group, actorId);

  // No surface given (Object mode without a pick): use the actor's largest face.
  let targetId = surfaceId;
  if (!targetId) {
    const areaById = new Map();
    for (const mesh of meshes) {
      for (const id of listMeshSurfaceIds(mesh)) {
        for (const [from, to] of surfaceTriangleRanges(mesh, id)) {
          for (let tri = from; tri < to; tri += 1) {
            const t = readTriangle(mesh, tri);
            if (t) areaById.set(id, (areaById.get(id) || 0) + triangleArea(t.p));
          }
        }
      }
    }
    let best = 0;
    for (const [id, area] of areaById) {
      if (area > best) { best = area; targetId = id; }
    }
    if (!targetId) return null;
  }

  const tris = [];
  let areaSum = 0;
  const centroid = new THREE.Vector3();
  for (const mesh of meshes) {
    for (const [from, to] of surfaceTriangleRanges(mesh, targetId)) {
      for (let tri = from; tri < to; tri += 1) {
        const t = readTriangle(mesh, tri);
        if (!t) continue;
        const area = triangleArea(t.p);
        if (area < 1e-10) continue;
        areaSum += area;
        centroid.addScaledVector(
          _a.copy(t.p[0]).add(t.p[1]).add(t.p[2]).multiplyScalar(1 / 3),
          area,
        );
        tris.push({ ...t, area });
      }
    }
  }
  if (!tris.length || areaSum <= 0) return null;
  centroid.multiplyScalar(1 / areaSum);

  const near = nearPoint ? new THREE.Vector3(nearPoint[0], nearPoint[1], nearPoint[2]) : null;
  const ranked = tris
    .map((t) => {
      let dist = -t.area;
      if (near) {
        _tri.set(t.p[0], t.p[1], t.p[2]).closestPointToPoint(near, _closest);
        dist = _closest.distanceTo(near);
      }
      return { t, dist };
    })
    .sort((x, y) => x.dist - y.dist);

  for (const { t } of ranked) {
    const frame = frameFromTriangle(t, centroid, viewPos);
    if (frame) return { actorId, surfaceId: targetId, ...frame };
  }
  return null;
}

function frameFromTriangle(t, center, viewPos) {
  const [p0, p1, p2] = t.p;
  const normal = new THREE.Vector3()
    .crossVectors(_a.copy(p1).sub(p0), _b.copy(p2).sub(p0))
    .normalize();
  if (!Number.isFinite(normal.x) || normal.lengthSq() < 0.5) return null;
  if (viewPos) {
    const toViewer = _c.set(viewPos[0], viewPos[1], viewPos[2]).sub(center);
    if (normal.dot(toViewer) < 0) normal.negate();
  }
  const { e1, e2 } = planeBasis(normal);
  const scale = EDITOR_UNITS_PER_METER;
  const plane = (p) => {
    const d = _a.copy(p).sub(p0);
    return [d.dot(e1) * scale, d.dot(e2) * scale];
  };
  const q1 = plane(p1);
  const q2 = plane(p2);
  const det = q1[0] * q2[1] - q2[0] * q1[1];
  if (Math.abs(det) < 1e-9) return null;
  // J * [q1 q2] = [dUV1 dUV2]
  const du1 = t.uv[1][0] - t.uv[0][0];
  const dv1 = t.uv[1][1] - t.uv[0][1];
  const du2 = t.uv[2][0] - t.uv[0][0];
  const dv2 = t.uv[2][1] - t.uv[0][1];
  const J = [
    [(du1 * q2[1] - du2 * q1[1]) / det, (du2 * q1[0] - du1 * q2[0]) / det],
    [(dv1 * q2[1] - dv2 * q1[1]) / det, (dv2 * q1[0] - dv1 * q2[0]) / det],
  ];
  if (Math.abs(J[0][0] * J[1][1] - J[0][1] * J[1][0]) < 1e-12) return null;
  const c2 = plane(center);
  return {
    origin: toArray(p0),
    normal: toArray(normal),
    e1: toArray(e1),
    e2: toArray(e2),
    center: toArray(center),
    J,
    tCenter: [
      t.uv[0][0] + J[0][0] * c2[0] + J[0][1] * c2[1],
      t.uv[0][1] + J[1][0] * c2[0] + J[1][1] * c2[1],
    ],
  };
}
