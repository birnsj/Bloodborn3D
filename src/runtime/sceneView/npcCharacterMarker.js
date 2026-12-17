import * as THREE from 'three';
import { toMeters } from '../../core/units.js';

/**
 * Editor-only upright capsule marker for an NpcCharacter actor (feet on floor).
 */
export function createNpcCharacterMarker() {
  const height = toMeters(160);
  const radius = toMeters(30);
  const cylLen = Math.max(0.01, height - radius * 2);
  const geo = new THREE.CapsuleGeometry(radius, cylLen, 4, 8);
  const mat = new THREE.MeshBasicMaterial({
    color: 0x6bcf7a,
    wireframe: true,
    transparent: true,
    opacity: 0.85,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'NpcCharacterMarker';
  // CapsuleGeometry is centered; lift so feet sit on the actor origin.
  mesh.position.y = height * 0.5;
  mesh.userData.editorOnly = true;
  mesh.userData.pickable = true;
  return mesh;
}
