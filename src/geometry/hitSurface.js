/**
 * Pick a structural surface id from a local-space hit normal (and optional point).
 * Physics reports a world hit; callers convert into the actor content frame first.
 */
import { faceNormal } from './convexBrush.js';
import {
  boxSurfaceIdFromLocalNormal,
  getStructuralComponent,
  resolveSurfaceMaterialId,
} from './surfaces.js';

function normalize3(v) {
  const x = Number(v?.x) || 0;
  const y = Number(v?.y) || 0;
  const z = Number(v?.z) || 0;
  const len = Math.hypot(x, y, z);
  if (!(len > 1e-8)) return { x: 0, y: 1, z: 0 };
  return { x: x / len, y: y / len, z: z / len };
}

function rampSurfaceIdFromLocalNormal(n) {
  if (n.y < -0.45) return 'bottom';
  if (Math.abs(n.x) >= Math.abs(n.z) && Math.abs(n.x) > 0.55) {
    return n.x >= 0 ? 'sidePos' : 'sideNeg';
  }
  if (n.y > 0.35) return 'slope';
  return 'high';
}

function stairSurfaceIdFromLocalNormal(n) {
  if (n.y > 0.55) return 'tread';
  if (n.y < -0.55) return 'bottom';
  return boxSurfaceIdFromLocalNormal(n.x, n.y, n.z);
}

function columnSurfaceIdFromLocalNormal(n) {
  if (n.y > 0.65) return 'capTop';
  if (n.y < -0.65) return 'capBottom';
  return 'shaft';
}

function archSurfaceIdFromLocalNormal(n) {
  if (n.y > 0.65) return 'top';
  if (n.y < -0.65) return 'bottom';
  if (Math.abs(n.z) >= Math.abs(n.x)) return n.z >= 0 ? 'front' : 'back';
  return 'outer';
}

function curvedWallSurfaceIdFromLocalNormal(n) {
  if (n.y > 0.65) return 'top';
  if (n.y < -0.65) return 'bottom';
  if (Math.abs(n.x) >= Math.abs(n.z) && Math.abs(n.x) > 0.7) {
    return n.x >= 0 ? 'endCap' : 'startCap';
  }
  return 'outer';
}

function convexSurfaceIdFromLocalNormal(comp, n) {
  const faces = comp?.geometry?.faces;
  if (!Array.isArray(faces) || !faces.length) return null;
  let bestId = null;
  let bestDot = -Infinity;
  for (const face of faces) {
    const fn = faceNormal(comp.geometry, face);
    if (!fn) continue;
    const dot = fn[0] * n.x + fn[1] * n.y + fn[2] * n.z;
    if (dot > bestDot) {
      bestDot = dot;
      bestId = face.id;
    }
  }
  return bestId;
}

/** Surface id for a structural component, or null when the actor is not structural. */
export function surfaceIdFromLocalHit(comp, localNormal, _localPoint = null) {
  if (!comp?.type) return null;
  const n = normalize3(localNormal);
  if (comp.type === 'Brush') return boxSurfaceIdFromLocalNormal(n.x, n.y, n.z);
  if (comp.type === 'ConvexBrush') return convexSurfaceIdFromLocalNormal(comp, n);
  if (comp.type === 'Ramp') return rampSurfaceIdFromLocalNormal(n);
  if (comp.type === 'Stair') return stairSurfaceIdFromLocalNormal(n);
  if (comp.type === 'Column') return columnSurfaceIdFromLocalNormal(n);
  if (comp.type === 'Arch') return archSurfaceIdFromLocalNormal(n);
  if (comp.type === 'CurvedWall') return curvedWallSurfaceIdFromLocalNormal(n);
  return null;
}

function firstOverrideMaterialId(overrides) {
  if (!overrides || typeof overrides !== 'object') return null;
  for (const value of Object.values(overrides)) {
    if (value) return String(value);
  }
  return null;
}

/**
 * Material id on the hit actor. Face overrides win for structural pieces.
 * Props use PrimitiveMesh / ModularPiece materialId, or the first StaticMesh slot override.
 */
export function materialIdFromActorHit(actor, localNormal, localPoint = null) {
  if (!actor) return null;
  const structural = getStructuralComponent(actor);
  if (structural) {
    const surfaceId = surfaceIdFromLocalHit(structural, localNormal, localPoint);
    return resolveSurfaceMaterialId(structural, surfaceId);
  }
  const primitive = actor.getComponent?.('PrimitiveMesh');
  if (primitive?.materialId) return primitive.materialId;
  const piece = actor.getComponent?.('ModularPiece');
  if (piece?.materialId) return piece.materialId;
  const mesh = actor.getComponent?.('StaticMesh');
  if (mesh) return firstOverrideMaterialId(mesh.materialOverrides);
  const npc = actor.getComponent?.('NpcCharacter');
  if (npc?.materialId) return npc.materialId;
  return null;
}

export function actorIsPlayProp(actor) {
  return Boolean(
    actor?.getComponent?.('StaticMesh')
    || actor?.getComponent?.('PrimitiveMesh'),
  );
}
