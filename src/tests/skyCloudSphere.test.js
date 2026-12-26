import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { SkyCloudSphere } from '../runtime/skyScene/SkyCloudSphere.js';
import { SkySceneBackdrop } from '../runtime/skyScene/SkySceneBackdrop.js';
import { buildSpikeSkyScene } from '../runtime/skyScene/skySceneSpike.js';

function cloudTexture() {
  const data = new Uint8Array([255, 255, 255, 180]);
  const tex = new THREE.DataTexture(data, 1, 1);
  tex.needsUpdate = true;
  return tex;
}

describe('sky cloud sphere', () => {
  it('scrolls the cloud texture over time', () => {
    const clouds = new SkyCloudSphere();
    clouds.setTexture(cloudTexture(), 'tex_sky_clouds');
    clouds.setScrollSpeed(0.5);
    clouds.tick(0.4);
    expect(clouds.texture.offset.x).toBeCloseTo(0.2);
    clouds.dispose();
  });

  it('draws after the sky image and before sky-scene buildings', () => {
    const backdrop = new SkySceneBackdrop();
    const clouds = new SkyCloudSphere();
    clouds.setTexture(cloudTexture(), 'tex_sky_clouds');
    backdrop.setCloudSphere(clouds);
    backdrop.setContent(buildSpikeSkyScene({ count: 1 }));
    const authoredBackground = new THREE.Color('#123456');
    const calls = [];
    backdrop.begin(authoredBackground);
    expect(backdrop.active).toBe(true);
    backdrop.draw(
      { render: (scene) => calls.push(scene) },
      new THREE.PerspectiveCamera(),
      new THREE.Scene(),
    );
    backdrop.end();
    expect(calls).toHaveLength(3);
    expect(calls[0].background).toBe(authoredBackground);
    expect(calls[1]).toBe(clouds.scene);
    expect(calls[2]).toBe(backdrop.scene);
    clouds.dispose();
    backdrop.dispose();
  });

  it('activates the backdrop when only clouds are set', () => {
    const backdrop = new SkySceneBackdrop();
    const clouds = new SkyCloudSphere();
    clouds.setTexture(cloudTexture(), 'tex_sky_clouds');
    backdrop.setCloudSphere(clouds);
    expect(backdrop.active).toBe(true);
    const calls = [];
    backdrop.begin(new THREE.Color('#abcdef'));
    backdrop.draw(
      { render: (scene) => calls.push(scene) },
      new THREE.PerspectiveCamera(),
      new THREE.Scene(),
    );
    expect(calls).toHaveLength(2);
    expect(calls[1]).toBe(clouds.scene);
    clouds.dispose();
    backdrop.dispose();
  });
});
