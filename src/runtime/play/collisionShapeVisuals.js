import * as THREE from 'three';
import { toMeters } from '../../core/units.js';
import {
  listCollisionShapes,
  normalizePlayerPawnHierarchy,
  primaryCollisionCapsule,
} from '../../characters/playerPawnHierarchy.js';
import { createProceduralCapsuleWireGeometry } from './proceduralCapsuleWireframe.js';

const WIRE_COLOR = 0x5cb8ff;

/** Low-poly wireframe tessellation for collision previews. */
export const COLLISION_WIRE_SEGMENTS = Object.freeze({
  capsuleRadial: 6,
  capsuleHemiRings: 2,
  sphereWidth: 10,
  sphereHeight: 6,
  cylinderRadial: 8,
});

/**
 * Build a Three.js group of wireframe collision shapes (meters).
 * Shape positions are local offsets from the body center (editor units).
 */
export function createCollisionWireframeGroup(hierarchyOrShapes) {
  const shapes = Array.isArray(hierarchyOrShapes)
    ? hierarchyOrShapes
    : listCollisionShapes(hierarchyOrShapes);

  const group = new THREE.Group();
  group.name = 'PlayerCollisionWireframes';

  for (const shape of shapes) {
    const mesh = createCollisionWireframeMesh(shape);
    if (mesh) group.add(mesh);
  }

  if (group.children.length === 0) {
    const fallback = primaryCollisionCapsule(null);
    const mesh = createCollisionWireframeMesh({
      shape: 'capsule',
      ...fallback,
      position: { x: 0, y: 0, z: 0 },
    });
    if (mesh) group.add(mesh);
  }

  return group;
}

/**
 * @param {object} shape normalized collision node fields
 * @returns {THREE.LineSegments|null}
 */
export function createCollisionWireframeMesh(shape) {
  if (!shape || typeof shape !== 'object') return null;
  const type = String(shape.shape || 'capsule');
  const pos = shape.position || {};
  const ox = toMeters(pos.x || 0);
  const oy = toMeters(pos.y || 0);
  const oz = toMeters(pos.z || 0);

  let geometry = null;
  if (type === 'sphere') {
    const r = Math.max(0.02, toMeters(shape.radius ?? 30));
    const sphere = new THREE.SphereGeometry(
      r,
      COLLISION_WIRE_SEGMENTS.sphereWidth,
      COLLISION_WIRE_SEGMENTS.sphereHeight,
    );
    geometry = new THREE.EdgesGeometry(sphere, 20);
    sphere.dispose();
  } else if (type === 'box') {
    const w = Math.max(0.04, toMeters(shape.width ?? 60));
    const h = Math.max(0.04, toMeters(shape.height ?? 160));
    const d = Math.max(0.04, toMeters(shape.depth ?? 60));
    const box = new THREE.BoxGeometry(w, h, d);
    geometry = new THREE.EdgesGeometry(box, 25);
    box.dispose();
  } else if (type === 'cylinder') {
    const h = Math.max(0.04, toMeters(shape.height ?? 160));
    const r = Math.max(0.02, toMeters(shape.radius ?? 30));
    const cyl = new THREE.CylinderGeometry(r, r, h, COLLISION_WIRE_SEGMENTS.cylinderRadial);
    geometry = new THREE.EdgesGeometry(cyl, 20);
    cyl.dispose();
  } else {
    // Procedural closed capsule — fewer segments than CapsuleGeometry wireframe.
    const height = Math.max(0.05, toMeters(shape.height ?? 160));
    const radius = Math.max(0.02, toMeters(shape.radius ?? 30));
    const cylLen = Math.max(0.01, height - radius * 2);
    geometry = createProceduralCapsuleWireGeometry(radius, cylLen, {
      radialSegments: COLLISION_WIRE_SEGMENTS.capsuleRadial,
      hemiRings: COLLISION_WIRE_SEGMENTS.capsuleHemiRings,
    });
  }

  const material = new THREE.LineBasicMaterial({
    color: WIRE_COLOR,
    transparent: true,
    opacity: 0.95,
    depthWrite: false,
  });
  const lines = new THREE.LineSegments(geometry, material);
  lines.name = `Collision.${type}`;
  lines.position.set(ox, oy, oz);
  lines.userData.collisionShape = true;
  return lines;
}

/** Dispose a wireframe group created by createCollisionWireframeGroup. */
export function disposeCollisionWireframeGroup(group) {
  if (!group) return;
  // Never free shared GLB cache resources or a character mesh still parented here.
  group.traverse((obj) => {
    if (obj.userData?.bbPawnCharacterMesh) return;
    let p = obj.parent;
    while (p) {
      if (p.userData?.bbPawnCharacterMesh) return;
      p = p.parent;
    }
    const geo = obj.geometry;
    if (geo && geo.userData?.bbShared !== true) geo.dispose?.();
    const mats = obj.material
      ? (Array.isArray(obj.material) ? obj.material : [obj.material])
      : [];
    for (const mat of mats) {
      if (!mat || mat.userData?.bbShared === true) continue;
      mat.dispose?.();
    }
  });
}

/**
 * Normalize hierarchy input for previews (accepts raw pawn or nodes list).
 */
export function collisionShapesFromPawn(pawn) {
  return listCollisionShapes(normalizePlayerPawnHierarchy(pawn));
}
