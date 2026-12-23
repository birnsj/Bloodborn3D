/**
 * Plain snapshots of Play static colliders (meters). Ragdoll worlds copy these
 * so limps hit the same floors / walls as locomotion without sharing the Play world.
 */
import { RAPIER } from './rapierModule.js';

function vec3(v) {
  return {
    x: Number(v?.x) || 0,
    y: Number(v?.y) || 0,
    z: Number(v?.z) || 0,
  };
}

function quat(q) {
  return {
    x: Number(q?.x) || 0,
    y: Number(q?.y) || 0,
    z: Number(q?.z) || 0,
    w: Number.isFinite(q?.w) ? q.w : 1,
  };
}

function copyFloats(src) {
  if (!src || !src.length) return [];
  return Array.from(src);
}

/**
 * @param {import('@dimforge/rapier3d-compat').Collider|null} collider
 * @returns {object|null}
 */
export function snapshotRapierCollider(collider) {
  if (!collider || collider.isSensor?.()) return null;
  let shapeType;
  try {
    shapeType = collider.shapeType();
  } catch {
    return null;
  }
  const base = {
    translation: vec3(collider.translation()),
    rotation: quat(collider.rotation()),
    friction: Number.isFinite(collider.friction?.()) ? collider.friction() : 0.9,
    restitution: Number.isFinite(collider.restitution?.()) ? collider.restitution() : 0,
  };
  const ST = RAPIER.ShapeType;
  if (shapeType === ST.Cuboid || shapeType === ST.RoundCuboid) {
    const he = collider.halfExtents?.();
    if (!he) return null;
    return { ...base, shape: 'cuboid', halfExtents: vec3(he) };
  }
  if (shapeType === ST.Ball) {
    return { ...base, shape: 'ball', radius: Math.max(0.01, Number(collider.radius()) || 0.1) };
  }
  if (shapeType === ST.Capsule) {
    return {
      ...base,
      shape: 'capsule',
      radius: Math.max(0.01, Number(collider.radius()) || 0.1),
      halfHeight: Math.max(0.01, Number(collider.halfHeight()) || 0.1),
    };
  }
  if (shapeType === ST.Cylinder || shapeType === ST.RoundCylinder) {
    return {
      ...base,
      shape: 'cylinder',
      radius: Math.max(0.01, Number(collider.radius()) || 0.1),
      halfHeight: Math.max(0.01, Number(collider.halfHeight()) || 0.1),
    };
  }
  if (shapeType === ST.ConvexPolyhedron || shapeType === ST.RoundConvexPolyhedron) {
    const vertices = copyFloats(collider.vertices?.());
    if (vertices.length < 9) return null;
    return { ...base, shape: 'convexHull', vertices };
  }
  if (shapeType === ST.TriMesh) {
    const vertices = copyFloats(collider.vertices?.());
    const indices = copyFloats(collider.indices?.());
    if (vertices.length < 9 || indices.length < 3) return null;
    return { ...base, shape: 'trimesh', vertices, indices };
  }
  return null;
}

/**
 * @param {Map<string, { colliders?: object[] }>|null|undefined} bodies
 * @returns {object[]}
 */
export function snapshotStaticCollidersFromBodies(bodies) {
  const out = [];
  if (!bodies || typeof bodies.values !== 'function') return out;
  for (const [actorId, entry] of bodies.entries()) {
    const colliders = entry?.colliders;
    if (!Array.isArray(colliders)) continue;
    for (const collider of colliders) {
      const snap = snapshotRapierCollider(collider);
      if (!snap) continue;
      if (actorId) snap.actorId = actorId;
      out.push(snap);
    }
  }
  return out;
}
