import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import {
  collectShadowFitBounds,
  fitDirectionalShadowCameras,
  stampDirectionalShadowAuthored,
} from '../runtime/directionalShadowFit.js';

function roomScene() {
  const scene = new THREE.Scene();
  const floor = new THREE.Mesh(new THREE.BoxGeometry(9, 0.2, 9));
  floor.position.set(0, 0.1, 0);
  floor.castShadow = true;
  floor.receiveShadow = true;
  scene.add(floor);

  const sun = new THREE.DirectionalLight(0xffffff, 1.1);
  sun.castShadow = true;
  sun.position.set(4, 5, 3);
  sun.shadow.camera.near = 0.5;
  sun.shadow.camera.far = 80;
  sun.shadow.camera.left = -20;
  sun.shadow.camera.right = 20;
  sun.shadow.camera.top = 20;
  sun.shadow.camera.bottom = -20;
  sun.shadow.camera.updateProjectionMatrix();
  stampDirectionalShadowAuthored(sun, { near: 0.5, far: 80, size: 20 });

  const holder = new THREE.Group();
  holder.position.copy(sun.position);
  // Starter sun aim: pitch -50°, yaw -30°. Target sits 1 m along local -Y.
  holder.rotation.set(THREE.MathUtils.degToRad(-50), THREE.MathUtils.degToRad(-30), 0);
  holder.add(sun);
  sun.position.set(0, 0, 0);
  sun.target.position.set(0, -1, 0);
  holder.add(sun.target);
  scene.add(holder);
  scene.updateMatrixWorld(true);
  return { scene, sun, floor };
}

function depthOf(sun, point) {
  const lightPos = new THREE.Vector3().setFromMatrixPosition(sun.matrixWorld);
  const targetPos = new THREE.Vector3().setFromMatrixPosition(sun.target.matrixWorld);
  const forward = targetPos.sub(lightPos).normalize();
  return point.clone().sub(lightPos).dot(forward);
}

describe('directional shadow fit', () => {
  it('covers a room corner that the authored near plane leaves behind the sun', () => {
    const { scene, sun } = roomScene();
    const northFloor = new THREE.Vector3(0, 0.2, -4.5);
    expect(depthOf(sun, northFloor)).toBeLessThan(sun.shadow.camera.near);

    const bounds = collectShadowFitBounds(scene);
    expect(bounds).not.toBeNull();
    expect(fitDirectionalShadowCameras(scene)).toBe(1);

    expect(sun.shadow.camera.near).toBeLessThan(depthOf(sun, northFloor));
    expect(sun.shadow.camera.far).toBeGreaterThan(depthOf(sun, new THREE.Vector3(0, 0.2, 4.5)));
    expect(sun.userData.bbShadowCameraAuthored).toEqual({ near: 0.5, far: 80, size: 20 });
  });

  it('keeps a larger authored frustum when the scene already fits', () => {
    const { scene, sun } = roomScene();
    sun.shadow.camera.near = -40;
    sun.shadow.camera.far = 120;
    sun.shadow.camera.left = -40;
    sun.shadow.camera.right = 40;
    sun.shadow.camera.top = 40;
    sun.shadow.camera.bottom = -40;
    stampDirectionalShadowAuthored(sun, { near: -40, far: 120, size: 40 });

    fitDirectionalShadowCameras(scene);
    expect(sun.shadow.camera.near).toBe(-40);
    expect(sun.shadow.camera.far).toBe(120);
    expect(sun.shadow.camera.right).toBe(40);
  });

  it('ignores a sky-sized mesh so the shadow frustum stays on the level', () => {
    const { scene, sun } = roomScene();
    const sky = new THREE.Mesh(new THREE.SphereGeometry(450000, 8, 6));
    sky.receiveShadow = true;
    scene.add(sky);
    fitDirectionalShadowCameras(scene);
    expect(sun.shadow.camera.right).toBeLessThan(100);
  });
});
