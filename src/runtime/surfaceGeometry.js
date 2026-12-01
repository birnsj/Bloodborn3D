import * as THREE from 'three';

/**
 * Three.js adapters for semantic surface groups. The surface-id rules themselves live in
 * ./surfaces.js (engine-neutral); only BufferGeometry mutation is here.
 */

/**
 * Add BufferGeometry groups for sequential triangle batches.
 * @param {THREE.BufferGeometry} geom
 * @param {Array<{ surfaceId: string, triCount: number }>} batches
 * @returns {string[]} surfaceIds aligned to materialIndex
 */
export function applySurfaceGroups(geom, batches) {
  if (geom.clearGroups) geom.clearGroups();
  const surfaceIds = [];
  let start = 0;
  for (let i = 0; i < batches.length; i += 1) {
    const { surfaceId, triCount } = batches[i];
    const count = Math.max(0, Math.round(triCount)) * 3;
    if (count <= 0) continue;
    geom.addGroup(start, count, surfaceIds.length);
    surfaceIds.push(surfaceId);
    start += count;
  }
  return surfaceIds;
}

/**
 * Reorder non-indexed triangle soup by semantic surface, then add groups.
 * classify(i0,i1,i2, getPos, getUv) → surfaceId
 * Mutates geom in place; returns surfaceIds array.
 */
export function regroupTrianglesBySurface(geom, surfaceOrder, classify) {
  const pos = geom.attributes.position;
  const uv = geom.attributes.uv;
  const triCount = (pos.count / 3) | 0;
  const buckets = Object.fromEntries(surfaceOrder.map((id) => [id, []]));
  const getPos = (i) => [pos.getX(i), pos.getY(i), pos.getZ(i)];
  const getUv = (i) => (uv ? [uv.getX(i), uv.getY(i)] : [0, 0]);

  for (let t = 0; t < triCount; t += 1) {
    const i0 = t * 3;
    const sid = classify(i0, i0 + 1, i0 + 2, getPos, getUv) || surfaceOrder[0];
    const bucket = buckets[sid] || buckets[surfaceOrder[0]];
    bucket.push(i0, i0 + 1, i0 + 2);
  }

  const newPos = [];
  const newUv = [];
  const batches = [];
  for (const sid of surfaceOrder) {
    const idxs = buckets[sid] || [];
    const tris = (idxs.length / 3) | 0;
    if (!tris) continue;
    for (const i of idxs) {
      newPos.push(pos.getX(i), pos.getY(i), pos.getZ(i));
      if (uv) newUv.push(uv.getX(i), uv.getY(i));
    }
    batches.push({ surfaceId: sid, triCount: tris });
  }

  geom.setAttribute('position', new THREE.Float32BufferAttribute(newPos, 3));
  if (uv) geom.setAttribute('uv', new THREE.Float32BufferAttribute(newUv, 2));
  const surfaceIds = applySurfaceGroups(geom, batches);
  geom.userData.surfaceIds = surfaceIds;
  geom.computeVertexNormals();
  return surfaceIds;
}
