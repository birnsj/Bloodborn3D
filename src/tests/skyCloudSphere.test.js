import { afterEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { SkyCloudSphere, skyCloudTextureRepeat } from '../runtime/skyScene/SkyCloudSphere.js';
import { SKY_CLOUD_POLE_FADE } from '../runtime/skyScene/skyCloudPoleFade.js';
import { SkySceneBackdrop } from '../runtime/skyScene/SkySceneBackdrop.js';
import { buildSpikeSkyScene } from '../runtime/skyScene/skySceneSpike.js';

function cloudTexture() {
  const data = new Uint8Array([255, 255, 255, 180]);
  const tex = new THREE.DataTexture(data, 1, 1);
  tex.needsUpdate = true;
  return tex;
}

describe('sky cloud sphere', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('fades the inner cloud layer to clear at the top and bottom poles', () => {
    const clouds = new SkyCloudSphere();
    const shader = { fragmentShader: '#include <map_fragment>\n' };
    clouds.material.onBeforeCompile(shader);
    expect(SKY_CLOUD_POLE_FADE).toBe(0.28);
    expect(shader.fragmentShader).toContain('smoothstep(0.0, 0.280000, min(vMapUv.y, 1.0 - vMapUv.y))');
    expect(shader.fragmentShader).toContain('diffuseColor.a *= skyCloudFade * skyCloudFade');
    clouds.dispose();
  });

  it('repeats a whole number of times so the wrap has no seam', () => {
    expect(skyCloudTextureRepeat(1536, 1024).x).toBe(1);
    expect(skyCloudTextureRepeat(1024, 768).x).toBe(2);
    expect(skyCloudTextureRepeat(1920, 1080).x).toBe(1);
    expect(skyCloudTextureRepeat(4096, 512).x).toBe(1);
    expect(skyCloudTextureRepeat(0, 0)).toEqual({ x: 1, y: 1 });
  });

  it('lets a pending load finish when the same texture is asked for again', () => {
    const loads = [];
    vi.spyOn(THREE.TextureLoader.prototype, 'load').mockImplementation((url, onLoad, _progress, onError) => {
      loads.push({ url, onLoad, onError });
    });
    const clouds = new SkyCloudSphere();

    clouds.setTextureUrl('/clouds.png', 'tex_clouds');
    clouds.setTextureUrl('/clouds.png', 'tex_clouds');
    expect(loads).toHaveLength(1);

    const tex = cloudTexture();
    loads[0].onLoad(tex);
    expect(clouds.texture).toBe(tex);
    expect(clouds.visible).toBe(true);

    // A different request still loads, and a failed one can be asked for again.
    clouds.setTextureUrl('/other.png', 'tex_other');
    loads[1].onError();
    clouds.setTextureUrl('/other.png', 'tex_other');
    expect(loads).toHaveLength(3);

    // Clearing drops the load in flight, so asking again starts a new one.
    clouds.setTextureUrl(null);
    clouds.setTextureUrl('/other.png', 'tex_other');
    expect(loads).toHaveLength(4);
    clouds.dispose();
  });

  it('maps a 2:1 cloud texture once around the sphere', () => {
    expect(skyCloudTextureRepeat(1024, 512)).toEqual({ x: 1, y: 1 });
    expect(skyCloudTextureRepeat(512, 512)).toEqual({ x: 2, y: 1 });

    const data = new Uint8Array(1024 * 512 * 4);
    const tex = new THREE.DataTexture(data, 1024, 512);
    tex.needsUpdate = true;
    const clouds = new SkyCloudSphere();
    clouds.setTexture(tex, 'tex_sky_clouds');
    expect(clouds.texture.repeat.x).toBe(1);
    expect(clouds.texture.repeat.y).toBe(1);
    clouds.dispose();
  });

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
