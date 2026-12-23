/**
 * Edit-mode wireframes for the same static colliders Play builds in Rapier.
 * Snapshots are meter-space copies from PhysicsWorld.exportStaticColliderSnapshots.
 */
import * as THREE from 'three';
import { ConvexGeometry } from 'three/addons/geometries/ConvexGeometry.js';

const DEBUG_COLOR = 0x44ffaa;

function debugMaterial() {
  return new THREE.MeshBasicMaterial({
    color: DEBUG_COLOR,
    wireframe: true,
    depthTest: true,
    transparent: true,
    opacity: 0.9,
  });
}

function stamp(mesh) {
  mesh.userData.bbCollisionHelper = true;
  mesh.userData.editorOnly = true;
  mesh.userData.pickable = false;
  mesh.frustumCulled = false;
  mesh.raycast = () => {};
  return mesh;
}

function hullPoints(vertices) {
  const points = [];
  for (let i = 0; i + 2 < vertices.length; i += 3) {
    points.push(new THREE.Vector3(vertices[i], vertices[i + 1], vertices[i + 2]));
  }
  return points;
}

function trimeshGeometry(vertices, indices) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geo.setIndex(indices);
  return geo;
}

/**
 * @param {object} snap
 * @returns {THREE.Mesh|null}
 */
export function createColliderDebugObject(snap) {
  if (!snap?.shape) return null;
  let geo = null;
  if (snap.shape === 'cuboid') {
    const h = snap.halfExtents || {};
    geo = new THREE.BoxGeometry(
      Math.max(0.02, (Number(h.x) || 0.01) * 2),
      Math.max(0.02, (Number(h.y) || 0.01) * 2),
      Math.max(0.02, (Number(h.z) || 0.01) * 2),
    );
  } else if (snap.shape === 'ball') {
    geo = new THREE.SphereGeometry(Math.max(0.01, Number(snap.radius) || 0.1), 16, 12);
  } else if (snap.shape === 'capsule') {
    const radius = Math.max(0.01, Number(snap.radius) || 0.1);
    const halfHeight = Math.max(0.01, Number(snap.halfHeight) || 0.1);
    geo = new THREE.CapsuleGeometry(radius, halfHeight * 2, 4, 12);
  } else if (snap.shape === 'cylinder') {
    const radius = Math.max(0.01, Number(snap.radius) || 0.1);
    const halfHeight = Math.max(0.01, Number(snap.halfHeight) || 0.1);
    geo = new THREE.CylinderGeometry(radius, radius, halfHeight * 2, 16);
  } else if (snap.shape === 'convexHull') {
    const points = hullPoints(snap.vertices || []);
    if (points.length < 4) return null;
    geo = new ConvexGeometry(points);
  } else if (snap.shape === 'trimesh') {
    const vertices = snap.vertices || [];
    const indices = snap.indices || [];
    if (vertices.length < 9 || indices.length < 3) return null;
    geo = trimeshGeometry(vertices, indices);
  }
  if (!geo) return null;
  const mesh = stamp(new THREE.Mesh(geo, debugMaterial()));
  const t = snap.translation || {};
  const r = snap.rotation || {};
  mesh.position.set(Number(t.x) || 0, Number(t.y) || 0, Number(t.z) || 0);
  mesh.quaternion.set(Number(r.x) || 0, Number(r.y) || 0, Number(r.z) || 0, Number.isFinite(r.w) ? r.w : 1);
  return mesh;
}

/**
 * @param {object[]} snapshots
 * @returns {THREE.Group}
 */
export function createColliderDebugGroup(snapshots) {
  const group = new THREE.Group();
  group.name = 'LevelCollisionOverlay';
  group.userData.bbCollisionHelper = true;
  group.userData.editorOnly = true;
  for (const snap of snapshots || []) {
    const mesh = createColliderDebugObject(snap);
    if (!mesh) continue;
    if (snap.actorId) mesh.userData.actorId = snap.actorId;
    group.add(mesh);
  }
  return group;
}
