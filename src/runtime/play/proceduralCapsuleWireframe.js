import * as THREE from 'three';

/**
 * Low-poly procedural capsule wireframe (closed end caps).
 * Editor/runtime preview only — not a physics mesh.
 *
 * @param {number} radius meters
 * @param {number} cylinderLength meters (distance between hemisphere centers)
 * @param {{ radialSegments?: number, hemiRings?: number }} [opts]
 * @returns {THREE.BufferGeometry}
 */
export function createProceduralCapsuleWireGeometry(radius, cylinderLength, opts = {}) {
  const r = Math.max(1e-4, Number(radius) || 0.02);
  const cyl = Math.max(1e-4, Number(cylinderLength) || 0.01);
  const radialSegments = Math.max(3, Math.min(16, Math.round(opts.radialSegments ?? 6)));
  const hemiRings = Math.max(1, Math.min(6, Math.round(opts.hemiRings ?? 2)));
  const halfCyl = cyl * 0.5;
  const positions = [];

  const pushSeg = (ax, ay, az, bx, by, bz) => {
    positions.push(ax, ay, az, bx, by, bz);
  };

  const addRing = (y, ringR) => {
    if (ringR < 1e-6) return;
    for (let i = 0; i < radialSegments; i += 1) {
      const a0 = (i / radialSegments) * Math.PI * 2;
      const a1 = ((i + 1) / radialSegments) * Math.PI * 2;
      pushSeg(
        Math.cos(a0) * ringR, y, Math.sin(a0) * ringR,
        Math.cos(a1) * ringR, y, Math.sin(a1) * ringR,
      );
    }
  };

  // Cylinder seam rings (closed caps start here).
  addRing(-halfCyl, r);
  addRing(halfCyl, r);

  // Hemisphere latitude rings (closed end caps).
  for (let h = 1; h <= hemiRings; h += 1) {
    const t = h / (hemiRings + 1);
    const phi = t * (Math.PI * 0.5);
    const rr = r * Math.cos(phi);
    const dy = r * Math.sin(phi);
    addRing(halfCyl + dy, rr);
    addRing(-halfCyl - dy, rr);
  }

  // Meridians from bottom pole → top pole (full silhouette).
  for (let i = 0; i < radialSegments; i += 1) {
    const a = (i / radialSegments) * Math.PI * 2;
    const cx = Math.cos(a);
    const cz = Math.sin(a);
    const path = [];
    path.push({ x: 0, y: -halfCyl - r, z: 0 });
    for (let h = hemiRings; h >= 1; h -= 1) {
      const t = h / (hemiRings + 1);
      const phi = t * (Math.PI * 0.5);
      const rr = r * Math.cos(phi);
      const dy = r * Math.sin(phi);
      path.push({ x: cx * rr, y: -halfCyl - dy, z: cz * rr });
    }
    path.push({ x: cx * r, y: -halfCyl, z: cz * r });
    path.push({ x: cx * r, y: halfCyl, z: cz * r });
    for (let h = 1; h <= hemiRings; h += 1) {
      const t = h / (hemiRings + 1);
      const phi = t * (Math.PI * 0.5);
      const rr = r * Math.cos(phi);
      const dy = r * Math.sin(phi);
      path.push({ x: cx * rr, y: halfCyl + dy, z: cz * rr });
    }
    path.push({ x: 0, y: halfCyl + r, z: 0 });
    for (let p = 0; p < path.length - 1; p += 1) {
      const A = path[p];
      const B = path[p + 1];
      pushSeg(A.x, A.y, A.z, B.x, B.y, B.z);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  return geometry;
}
