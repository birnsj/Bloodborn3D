/**
 * Install Play static colliders into a ragdoll Rapier world.
 * Walls get a modest rebound; floor-like slabs stay dead so landings do not hop.
 */
import { RAPIER } from '../physics/rapierModule.js';
import { groundCollisionGroups } from './ragdollRig.js';

/** Walls rebound even when character restitution is 0 (the shipped default). */
export const RAGDOLL_WALL_RESTITUTION = 0.22;

function colliderDescFromSnapshot(snap) {
  if (!snap?.shape) return null;
  if (snap.shape === 'cuboid') {
    const h = snap.halfExtents || {};
    return RAPIER.ColliderDesc.cuboid(
      Math.max(0.01, Number(h.x) || 0.01),
      Math.max(0.01, Number(h.y) || 0.01),
      Math.max(0.01, Number(h.z) || 0.01),
    );
  }
  if (snap.shape === 'ball') {
    return RAPIER.ColliderDesc.ball(Math.max(0.01, Number(snap.radius) || 0.1));
  }
  if (snap.shape === 'capsule') {
    return RAPIER.ColliderDesc.capsule(
      Math.max(0.01, Number(snap.halfHeight) || 0.1),
      Math.max(0.01, Number(snap.radius) || 0.1),
    );
  }
  if (snap.shape === 'cylinder') {
    return RAPIER.ColliderDesc.cylinder(
      Math.max(0.01, Number(snap.halfHeight) || 0.1),
      Math.max(0.01, Number(snap.radius) || 0.1),
    );
  }
  if (snap.shape === 'convexHull') {
    const verts = snap.vertices;
    if (!verts || verts.length < 9) return null;
    const packed = verts instanceof Float32Array ? verts : Float32Array.from(verts);
    return RAPIER.ColliderDesc.convexHull(packed);
  }
  if (snap.shape === 'trimesh') {
    const verts = snap.vertices;
    const idx = snap.indices;
    if (!verts || verts.length < 9 || !idx || idx.length < 3) return null;
    const packedV = verts instanceof Float32Array ? verts : Float32Array.from(verts);
    const packedI = idx instanceof Uint32Array ? idx : Uint32Array.from(idx);
    return RAPIER.ColliderDesc.trimesh(packedV, packedI);
  }
  return null;
}

/** Wide thin slabs are floors / ceilings. Cubes and crates are props, not floors. */
export function isFloorLikeColliderSnapshot(snap) {
  if (!snap || snap.shape !== 'cuboid' || !snap.halfExtents) return false;
  const x = Math.abs(Number(snap.halfExtents.x) || 0);
  const y = Math.abs(Number(snap.halfExtents.y) || 0);
  const z = Math.abs(Number(snap.halfExtents.z) || 0);
  return y > 0 && y <= 0.22 && y < x && y < z && x >= 0.75 && z >= 0.75;
}

/**
 * @param {import('@dimforge/rapier3d-compat').World} world
 * @param {object[]|null|undefined} snapshots
 * @param {{ floorFriction?: number, bodyRestitution?: number }} [options]
 * @returns {number} how many colliders were added
 */
export function addRagdollEnvironmentColliders(world, snapshots, options = {}) {
  if (!world || !Array.isArray(snapshots) || snapshots.length === 0) return 0;
  const floorFriction = Math.max(0.4, Number(options.floorFriction) || 0.6);
  const bodyRestitution = Math.max(0, Number(options.bodyRestitution) || 0);
  const maxRule = RAPIER.CoefficientCombineRule?.Max ?? 3;
  let added = 0;
  for (const snap of snapshots) {
    const desc = colliderDescFromSnapshot(snap);
    if (!desc) continue;
    const t = snap.translation || {};
    const r = snap.rotation || {};
    const floorLike = isFloorLikeColliderSnapshot(snap);
    const authored = Math.max(0, Number(snap.restitution) || 0);
    const restitution = floorLike
      ? 0
      : Math.max(authored, bodyRestitution, RAGDOLL_WALL_RESTITUTION);
    // Prop tops and walls stay slick enough that a draped limp slides off instead of freezing.
    const minRule = RAPIER.CoefficientCombineRule?.Min ?? 1;
    const friction = floorLike
      ? Math.max(floorFriction, Number(snap.friction) || 0)
      : 0.08;
    desc
      .setFriction(friction)
      .setFrictionCombineRule(floorLike ? maxRule : minRule)
      .setRestitution(restitution)
      .setRestitutionCombineRule(maxRule)
      .setCollisionGroups(groundCollisionGroups());
    const body = world.createRigidBody(
      RAPIER.RigidBodyDesc.fixed()
        .setTranslation(Number(t.x) || 0, Number(t.y) || 0, Number(t.z) || 0)
        .setRotation({
          x: Number(r.x) || 0,
          y: Number(r.y) || 0,
          z: Number(r.z) || 0,
          w: Number.isFinite(r.w) ? r.w : 1,
        }),
    );
    const collider = world.createCollider(desc, body);
    options.onCollider?.(collider, snap);
    added += 1;
  }
  return added;
}

function quatOf(snap) {
  const r = snap?.rotation || {};
  return {
    x: Number(r.x) || 0,
    y: Number(r.y) || 0,
    z: Number(r.z) || 0,
    w: Number.isFinite(r.w) ? r.w : 1,
  };
}

function rotateByQuat(v, q) {
  const tx = 2 * (q.y * v.z - q.z * v.y);
  const ty = 2 * (q.z * v.x - q.x * v.z);
  const tz = 2 * (q.x * v.y - q.y * v.x);
  return {
    x: v.x + q.w * tx + (q.y * tz - q.z * ty),
    y: v.y + q.w * ty + (q.z * tx - q.x * tz),
    z: v.z + q.w * tz + (q.x * ty - q.y * tx),
  };
}

function rotateByQuatInverse(v, q) {
  return rotateByQuat(v, { x: -q.x, y: -q.y, z: -q.z, w: q.w });
}

function cuboidUnstickLocal(local, half) {
  const pad = 0.55;
  const hx = Math.abs(Number(half?.x) || 0) + pad;
  const hy = Math.abs(Number(half?.y) || 0);
  const hz = Math.abs(Number(half?.z) || 0) + pad;
  if (Math.abs(local.x) > hx || Math.abs(local.z) > hz) return null;
  if (local.y < -hy - 0.2 || local.y > hy + 0.75) return null;
  const exitX = hx - Math.abs(local.x);
  const exitZ = hz - Math.abs(local.z);
  let lx = 0;
  let lz = 0;
  if (exitX <= exitZ) lx = local.x >= 0 ? 1 : -1;
  else lz = local.z >= 0 ? 1 : -1;
  if (lx === 0 && lz === 0) lx = 1;
  return { x: lx, y: 0, z: lz };
}

/**
 * Horizontal push that slides a draped / piled limp off a nearby prop or wall.
 * Floor-like slabs are ignored so a settled body on the ground stays put.
 * @param {{ x: number, y: number, z: number }} point
 * @param {object[]|null|undefined} snapshots
 * @returns {{ x: number, z: number }|null}
 */
export function propUnstickOffset(point, snapshots) {
  if (!point || !Array.isArray(snapshots) || snapshots.length === 0) return null;
  let best = null;
  let bestDist = Infinity;
  for (const snap of snapshots) {
    if (!snap || isFloorLikeColliderSnapshot(snap)) continue;
    const t = snap.translation || {};
    const origin = {
      x: Number(t.x) || 0,
      y: Number(t.y) || 0,
      z: Number(t.z) || 0,
    };
    const q = quatOf(snap);
    const local = rotateByQuatInverse({
      x: (Number(point.x) || 0) - origin.x,
      y: (Number(point.y) || 0) - origin.y,
      z: (Number(point.z) || 0) - origin.z,
    }, q);
    let localPush = null;
    if (snap.shape === 'cuboid') {
      localPush = cuboidUnstickLocal(local, snap.halfExtents);
    } else if (snap.shape === 'ball' || snap.shape === 'capsule' || snap.shape === 'cylinder') {
      const radius = Math.max(0.01, Number(snap.radius) || 0.1) + 0.34;
      const halfH = snap.shape === 'ball' ? radius : Math.abs(Number(snap.halfHeight) || 0);
      const xz = Math.hypot(local.x, local.z);
      if (xz <= radius && local.y >= -halfH - 0.2 && local.y <= halfH + 0.75) {
        const inv = xz > 1e-4 ? 1 / xz : 0;
        localPush = xz > 1e-4 ? { x: local.x * inv, y: 0, z: local.z * inv } : { x: 1, y: 0, z: 0 };
      }
    }
    if (!localPush) continue;
    const dist = Math.hypot(local.x, local.z);
    if (dist >= bestDist) continue;
    const world = rotateByQuat(localPush, q);
    const len = Math.hypot(world.x, world.z) || 1;
    best = { x: world.x / len, z: world.z / len };
    bestDist = dist;
  }
  return best;
}
