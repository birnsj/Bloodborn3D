/** Half-extents in meters from a full AABB size; defaults to 0.5³ (1 m cube). */
export function halfExtentsFromMeshBounds(boundsMeters) {
  const sizeOr = (v, fallback) => {
    const n = Number(v);
    return Number.isFinite(n) && n > 0 ? n : fallback;
  };
  if (!boundsMeters) return { x: 0.5, y: 0.5, z: 0.5 };
  return {
    x: Math.max(0.01, sizeOr(boundsMeters.x, 1) * 0.5),
    y: Math.max(0.01, sizeOr(boundsMeters.y, 1) * 0.5),
    z: Math.max(0.01, sizeOr(boundsMeters.z, 1) * 0.5),
  };
}

export function normalizePositiveVec3(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const x = Number(raw.x);
  const y = Number(raw.y);
  const z = Number(raw.z);
  if (![x, y, z].every((v) => Number.isFinite(v) && v > 0)) return null;
  return { x, y, z };
}

export function normalizeFiniteVec3(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const x = Number(raw.x);
  const y = Number(raw.y);
  const z = Number(raw.z);
  if (![x, y, z].every((v) => Number.isFinite(v))) return null;
  return { x, y, z };
}

/**
 * Batch 6 improvement: prefer convex hull for irregular primitives (cone, polyhedra)
 * instead of loose sphere/cylinder approximations. Exact primitives keep Rapier shapes.
 */
export function autoCollisionMode(primitive) {
  switch (primitive) {
    case 'box':
    case 'roundedBox':
    case 'plane':
    case 'shape':
    case 'text':
    case 'circle':
    case 'ring':
      return 'box';
    case 'sphere':
      return 'sphere';
    case 'capsule':
      return 'capsule';
    case 'cylinder':
      return 'cylinder';
    case 'cone':
    case 'icosahedron':
    case 'octahedron':
    case 'dodecahedron':
    case 'tetrahedron':
    default:
      return 'convex';
  }
}


export function eulerDegreesToQuat({ x = 0, y = 0, z = 0 }) {
  const toRad = Math.PI / 180;
  const hx = x * toRad * 0.5;
  const hy = y * toRad * 0.5;
  const hz = z * toRad * 0.5;
  const cx = Math.cos(hx);
  const sx = Math.sin(hx);
  const cy = Math.cos(hy);
  const sy = Math.sin(hy);
  const cz = Math.cos(hz);
  const sz = Math.sin(hz);
  return {
    x: sx * cy * cz - cx * sy * sz,
    y: cx * sy * cz + sx * cy * sz,
    z: cx * cy * sz - sx * sy * cz,
    w: cx * cy * cz + sx * sy * sz,
  };
}
