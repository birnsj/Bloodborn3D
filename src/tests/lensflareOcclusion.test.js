/**
 * Lensflare wall occlusion: hide the whole flare when a solid mesh sits between
 * the camera and the light — without depth-testing the soft sprites or RTT.
 */
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import {
  applyLensflareWallOcclusion,
  collectLensflareOccluders,
  LENSFLARE_OCCLUSION_EPSILON_M,
} from '../runtime/lensflareOcclusion.js';

function sceneWithWallAndFlare() {
  const root = new THREE.Group();
  const wall = new THREE.Mesh(
    new THREE.PlaneGeometry(4, 4),
    new THREE.MeshBasicMaterial(),
  );
  wall.position.set(0, 0, -2);
  wall.userData.pickable = true;
  wall.userData.actorId = 'wall';
  const flare = new THREE.Object3D();
  flare.userData.bbLensflare = true;
  flare.position.set(0, 0, -5);
  root.add(wall, flare);
  root.updateMatrixWorld(true);
  return { root, wall, flare };
}

describe('lensflare wall occlusion', () => {
  it('collects pickable scene meshes and skips editor / flare chrome', () => {
    const { root, wall } = sceneWithWallAndFlare();
    const helper = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.1));
    helper.userData.editorOnly = true;
    helper.userData.pickable = true;
    root.add(helper);
    const out = [];
    collectLensflareOccluders(root, out);
    expect(out).toEqual([wall]);
  });

  it('never uses a skinned mesh as an occluder (CPU skinned raycast cost ~17 ms per frame)', () => {
    const { root, wall, flare } = sceneWithWallAndFlare();
    wall.position.set(3, 0, -2); // move the wall out of the ray
    const bone = new THREE.Bone();
    const geometry = new THREE.BoxGeometry(2, 2, 2);
    const count = geometry.attributes.position.count;
    geometry.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(new Array(count * 4).fill(0), 4));
    geometry.setAttribute('skinWeight', new THREE.Float32BufferAttribute(
      Array.from({ length: count }, () => [1, 0, 0, 0]).flat(), 4,
    ));
    const character = new THREE.SkinnedMesh(geometry, new THREE.MeshBasicMaterial());
    character.add(bone);
    character.bind(new THREE.Skeleton([bone]));
    character.position.set(0, 0, -2); // exactly between the camera and the flare
    root.add(character);
    root.updateMatrixWorld(true);
    const out = [];
    collectLensflareOccluders(root, out);
    expect(out).toEqual([wall]);
    const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 100);
    camera.position.set(0, 0, 2);
    camera.updateMatrixWorld(true);
    flare.visible = true;
    applyLensflareWallOcclusion(root, camera);
    expect(flare.visible).toBe(true);
  });

  it('hides a flare when a wall is between the camera and the light', () => {
    const { root, flare } = sceneWithWallAndFlare();
    const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 100);
    camera.position.set(0, 0, 2);
    camera.updateMatrixWorld(true);
    flare.visible = true;
    applyLensflareWallOcclusion(root, camera);
    expect(flare.visible).toBe(false);
  });

  it('keeps a flare visible when the camera has a clear line of sight', () => {
    const { root, flare, wall } = sceneWithWallAndFlare();
    wall.position.set(3, 0, -2);
    root.updateMatrixWorld(true);
    const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 100);
    camera.position.set(0, 0, 2);
    camera.updateMatrixWorld(true);
    flare.visible = true;
    applyLensflareWallOcclusion(root, camera);
    expect(flare.visible).toBe(true);
  });

  it('does not unhide a flare already off for ortho / Flare chip', () => {
    const { root, flare } = sceneWithWallAndFlare();
    flare.visible = false;
    const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 100);
    camera.position.set(0, 0, 2);
    camera.updateMatrixWorld(true);
    applyLensflareWallOcclusion(root, camera);
    expect(flare.visible).toBe(false);
  });

  it('uses a small epsilon so flush lights are not self-blocked', () => {
    expect(LENSFLARE_OCCLUSION_EPSILON_M).toBeGreaterThan(0);
    expect(LENSFLARE_OCCLUSION_EPSILON_M).toBeLessThan(0.5);
  });
});
