import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { toMeters } from '../core/units.js';
import { seatCharacterMesh } from '../runtime/play/seatCharacterMesh.js';

function bounds(root) {
  root.updateMatrixWorld(true);
  return new THREE.Box3().setFromObject(root);
}

describe('seatCharacterMesh', () => {
  it('stands a centered short mesh on the capsule feet and scales it to the capsule', () => {
    const root = new THREE.Group();
    root.add(new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.3, 0.2)));
    seatCharacterMesh(root, 160);
    const box = bounds(root);
    const feet = -toMeters(160) * 0.5;
    expect(box.min.y).toBeCloseTo(feet, 4);
    expect(box.max.y - box.min.y).toBeCloseTo(toMeters(160), 3);
    expect(box.getCenter(new THREE.Vector3()).x).toBeCloseTo(0, 4);
  });

  it('does not rescale a feet-origin mesh that is already near the capsule height', () => {
    const root = new THREE.Group();
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.4, 1.75, 0.2));
    mesh.position.y = 1.75 / 2;
    root.add(mesh);
    seatCharacterMesh(root, 160);
    expect(root.scale.y).toBeCloseTo(1, 5);
    const box = bounds(root);
    expect(box.min.y).toBeCloseTo(-toMeters(160) * 0.5, 4);
    expect(box.max.y - box.min.y).toBeCloseTo(1.75, 3);
  });

  it('does not 100×-scale a Meshy Armature 0.01 skinned bind-pose meter mesh', () => {
    const geo = new THREE.BoxGeometry(0.5, 1.7, 0.3);
    geo.computeBoundingBox();
    const mat = new THREE.MeshBasicMaterial();
    const bone = new THREE.Bone();
    bone.position.y = 90;
    const skeleton = new THREE.Skeleton([bone]);
    const skinned = new THREE.SkinnedMesh(geo, mat);
    skinned.add(bone);
    skinned.bind(skeleton);
    const armature = new THREE.Group();
    armature.scale.setScalar(0.01);
    armature.add(skinned);
    const root = new THREE.Group();
    root.add(armature);

    seatCharacterMesh(root, 160);
    // Must not treat the 0.01× AABB (~1.7 cm) as the real height.
    expect(root.scale.y).toBeCloseTo(1, 5);
    expect(root.scale.y).toBeLessThan(2);

    geo.dispose();
    mat.dispose();
  });
});