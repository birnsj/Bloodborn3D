import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { SkySceneBackdrop } from '../runtime/skyScene/SkySceneBackdrop.js';
import { buildSpikeSkyScene } from '../runtime/skyScene/skySceneSpike.js';

describe('sky scene backdrop (spike)', () => {
  it('is inactive until it is enabled and has content', () => {
    const backdrop = new SkySceneBackdrop();
    expect(backdrop.active).toBe(false);
    backdrop.setContent(buildSpikeSkyScene({ count: 4 }));
    expect(backdrop.active).toBe(true);
    backdrop.setEnabled(false);
    expect(backdrop.active).toBe(false);
  });

  it('replaces content and disposes the old object tree', () => {
    const backdrop = new SkySceneBackdrop();
    const first = buildSpikeSkyScene({ count: 3 });
    const disposeSpy = vi.fn();
    first.children[0].geometry.dispose = disposeSpy;
    backdrop.setContent(first);
    const second = buildSpikeSkyScene({ count: 2 });
    backdrop.setContent(second);
    expect(disposeSpy).toHaveBeenCalledTimes(1);
    expect(backdrop.scene.children).toEqual([second]);
    backdrop.dispose();
    expect(backdrop.content).toBeNull();
    expect(backdrop.active).toBe(false);
  });

  it('clamps parallax scale to zero or more and defaults bad values to 0', () => {
    const backdrop = new SkySceneBackdrop();
    backdrop.setParallaxScale(-2);
    expect(backdrop.parallaxScale).toBe(0);
    backdrop.setParallaxScale(0.25);
    expect(backdrop.parallaxScale).toBe(0.25);
    backdrop.setParallaxScale(Number.NaN);
    expect(backdrop.parallaxScale).toBe(0);
  });

  it('draws the authored background, then the sky scene, with the camera rotation and scaled position', () => {
    const backdrop = new SkySceneBackdrop();
    backdrop.setContent(buildSpikeSkyScene({ count: 2 }));
    backdrop.setParallaxScale(0.5);
    const authoredBackground = new THREE.Color('#123456');
    const levelScene = new THREE.Scene();
    levelScene.background = authoredBackground;

    const camera = new THREE.PerspectiveCamera(60, 2, 0.5, 500);
    camera.position.set(10, 4, -6);
    camera.rotation.set(0.2, 1.1, 0);
    camera.updateMatrixWorld();

    const calls = [];
    const renderer = { render: (scene, cam) => calls.push({ scene, cam }) };

    backdrop.begin(authoredBackground);
    expect(backdrop.drawing).toBe(true);
    backdrop.draw(renderer, camera, levelScene);
    backdrop.end();
    expect(backdrop.drawing).toBe(false);

    expect(calls).toHaveLength(2);
    expect(calls[0].scene).not.toBe(backdrop.scene);
    expect(calls[0].scene.background).toBe(authoredBackground);
    expect(calls[1].scene).toBe(backdrop.scene);
    expect(calls[1].cam).toBe(backdrop.camera);
    expect(backdrop.camera.quaternion.angleTo(camera.quaternion)).toBeLessThan(1e-6);
    expect(backdrop.camera.position.x).toBeCloseTo(5);
    expect(backdrop.camera.position.y).toBeCloseTo(2);
    expect(backdrop.camera.position.z).toBeCloseTo(-3);
    expect(backdrop.camera.fov).toBe(60);
    expect(backdrop.camera.far).toBeGreaterThan(camera.far);
  });

  it('yaws the sky camera and raises the sky scene without pitching', () => {
    const backdrop = new SkySceneBackdrop();
    backdrop.setContent(buildSpikeSkyScene({ count: 1 }));
    backdrop.setSkyTurn(90, 200);
    const camera = new THREE.PerspectiveCamera(60, 1, 0.5, 500);
    camera.quaternion.identity();
    const renderer = { render: () => {} };
    backdrop.begin(null);
    backdrop.draw(renderer, camera, new THREE.Scene());
    backdrop.end();
    expect(backdrop.camera.quaternion.angleTo(camera.quaternion)).toBeGreaterThan(0.1);
    expect(backdrop.scene.position.y).toBeCloseTo(2);
    const pitched = camera.quaternion.clone();
    pitched.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), 0.2));
    expect(backdrop.camera.quaternion.angleTo(pitched)).toBeGreaterThan(0.05);
    backdrop.setSkyTurn(0, 0);
    backdrop.begin(null);
    backdrop.draw(renderer, camera, new THREE.Scene());
    backdrop.end();
    expect(backdrop.camera.quaternion.angleTo(camera.quaternion)).toBeLessThan(1e-6);
    expect(backdrop.scene.position.y).toBeCloseTo(0);
  });

  it('turns the sky about world up, so looking up or down does not tilt it', () => {
    const backdrop = new SkySceneBackdrop();
    backdrop.setContent(buildSpikeSkyScene({ count: 1 }));
    backdrop.setSkyTurn(90, 0);
    const camera = new THREE.PerspectiveCamera(60, 1, 0.5, 500);
    camera.rotation.set(0.6, 0, 0, 'YXZ');

    backdrop.begin(null);
    backdrop.draw({ render() {} }, camera, new THREE.Scene());
    backdrop.end();

    const expected = new THREE.Quaternion()
      .setFromAxisAngle(new THREE.Vector3(0, 1, 0), THREE.MathUtils.degToRad(-90))
      .multiply(camera.quaternion);
    expect(backdrop.camera.quaternion.angleTo(expected)).toBeLessThan(1e-6);
    // The horizon stays level: the camera's right axis has no vertical part.
    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(backdrop.camera.quaternion);
    expect(right.y).toBeCloseTo(0);
    backdrop.dispose();
  });

  it('follows the world look of a parented play camera so sky objects stay put', () => {
    const backdrop = new SkySceneBackdrop();
    backdrop.setContent(buildSpikeSkyScene({ count: 1 }));
    backdrop.setParallaxScale(0.5);
    const rig = new THREE.Object3D();
    rig.position.set(8, 0, -4);
    rig.rotation.y = 0.7;
    const camera = new THREE.PerspectiveCamera(60, 1, 0.5, 500);
    camera.position.set(0, 2, 0);
    camera.rotation.x = 0.25;
    rig.add(camera);
    rig.updateMatrixWorld(true);

    backdrop.begin(null);
    backdrop.draw({ render() {} }, camera, new THREE.Scene());
    backdrop.end();

    const worldQuat = new THREE.Quaternion();
    const worldPos = new THREE.Vector3();
    camera.getWorldQuaternion(worldQuat);
    camera.getWorldPosition(worldPos);
    expect(backdrop.camera.quaternion.angleTo(worldQuat)).toBeLessThan(1e-6);
    expect(backdrop.camera.quaternion.angleTo(camera.quaternion)).toBeGreaterThan(0.1);
    expect(backdrop.camera.position.x).toBeCloseTo(worldPos.x * 0.5);
    expect(backdrop.camera.position.y).toBeCloseTo(worldPos.y * 0.5);
    expect(backdrop.camera.position.z).toBeCloseTo(worldPos.z * 0.5);
    backdrop.dispose();
  });

  it('skips the authored background pass when there is none', () => {
    const backdrop = new SkySceneBackdrop();
    backdrop.setContent(buildSpikeSkyScene({ count: 1 }));
    const calls = [];
    backdrop.begin(null);
    backdrop.draw({ render: (scene) => calls.push(scene) }, new THREE.PerspectiveCamera(), new THREE.Scene());
    expect(calls).toEqual([backdrop.scene]);
  });
});
