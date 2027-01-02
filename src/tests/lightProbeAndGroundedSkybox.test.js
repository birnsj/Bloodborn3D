import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { LightProbeGenerator } from 'three/addons/lights/LightProbeGenerator.js';
import { WorldEnvironmentController } from '../runtime/WorldEnvironmentController.js';
import { loadEnvironmentEquirect } from '../runtime/environmentMapCache.js';
import { createFakeRenderer } from './helpers/fakeRenderer.js';

// Image decode, PMREM and cube readback need a browser and WebGL; the controller itself is real.
vi.mock('../runtime/studioEnvironment.js', () => ({ installStudioEnvironment: () => null }));
vi.mock('three/addons/lights/LightProbeGenerator.js', () => ({
  LightProbeGenerator: { fromCubeRenderTarget: vi.fn() },
}));
vi.mock('../runtime/environmentMapCache.js', () => ({
  loadEnvironmentEquirect: vi.fn(),
  buildPmremFromEquirect: () => {
    const texture = new THREE.CubeTexture();
    return { texture, dispose: () => {} };
  },
  disposePmremTarget: (target) => target?.dispose?.(),
}));

let bakes;
let controller;

beforeEach(() => {
  bakes = [];
  LightProbeGenerator.fromCubeRenderTarget.mockReset();
  LightProbeGenerator.fromCubeRenderTarget.mockImplementation(
    (renderer, target) => new Promise((resolve, reject) => {
      bakes.push({ target, resolve: () => resolve(new THREE.LightProbe()), reject });
    }),
  );
  loadEnvironmentEquirect.mockReset();
  loadEnvironmentEquirect.mockImplementation(async () => {
    const panorama = new THREE.Texture();
    panorama.mapping = THREE.EquirectangularReflectionMapping;
    return panorama;
  });
  controller = new WorldEnvironmentController(createFakeRenderer(), new THREE.Scene());
  controller.setAssetUrlResolver((id) => `/${id}.hdr`);
});

afterEach(() => {
  controller.dispose();
});

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

async function apply(patch = {}) {
  controller.apply({ backgroundType: 'environment', environmentAssetId: 'tex_hdr', ...patch });
  await flush();
}

const probes = () => controller.scene.children.filter((child) => child.isLightProbe);
const grounded = () => controller.scene.getObjectByName('WorldGroundedSkybox');

describe('light probe baking', () => {
  const lit = { lightProbeEnabled: true, lightProbeIntensity: 1 };

  it('bakes once per environment image, not once per world edit', async () => {
    await apply(lit);
    bakes[0].resolve();
    await flush();
    const probe = probes()[0];

    await apply(lit);
    await apply({ ...lit, backgroundIntensity: 0.5 });
    await apply({ ...lit, environmentIntensity: 2 });

    expect(bakes).toHaveLength(1);
    expect(probes()).toEqual([probe]);
  });

  it('does not start a second bake while one is running', async () => {
    await apply(lit);
    await apply(lit);
    expect(bakes).toHaveLength(1);
  });

  it('changes intensity on the existing probe', async () => {
    await apply(lit);
    bakes[0].resolve();
    await flush();

    await apply({ ...lit, lightProbeIntensity: 2.5 });

    expect(bakes).toHaveLength(1);
    expect(probes()[0].intensity).toBe(2.5);
  });

  it('uses the intensity set while the bake was running', async () => {
    await apply(lit);
    await apply({ ...lit, lightProbeIntensity: 3 });
    bakes[0].resolve();
    await flush();

    expect(probes()[0].intensity).toBe(3);
  });

  it('bakes again for a new environment image and keeps only the newest result', async () => {
    await apply(lit);
    await apply({ ...lit, environmentAssetId: 'tex_next' });
    expect(bakes).toHaveLength(2);
    expect(bakes[1].target).not.toBe(bakes[0].target);

    bakes[1].resolve();
    await flush();
    const newest = probes()[0];
    bakes[0].resolve();
    await flush();

    expect(probes()).toEqual([newest]);
  });

  it('adds no probe when it is turned off during the bake', async () => {
    await apply(lit);
    await apply({ lightProbeEnabled: false });
    bakes[0].resolve();
    await flush();

    expect(probes()).toHaveLength(0);
  });

  it('bakes again after being turned off and on', async () => {
    await apply(lit);
    await apply({ lightProbeEnabled: false });
    await apply(lit);
    bakes[0].resolve();
    bakes[1].resolve();
    await flush();

    expect(bakes).toHaveLength(2);
    expect(probes()).toHaveLength(1);
  });

  it('retries a failed bake on the next sync', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    await apply(lit);
    bakes[0].reject(new Error('readback failed'));
    await flush();

    await apply(lit);

    expect(bakes).toHaveLength(2);
    expect(warn).toHaveBeenCalledTimes(1);
    warn.mockRestore();
  });
});

describe('grounded skybox source', () => {
  const ground = { groundedSkybox: { enabled: true, height: 15, radius: 100 } };
  const noFade = { skyboxTopFade: 0, skyboxBottomFade: 0, skyboxSkyOffset: 0 };

  it('samples the flat panorama, never the cube lighting map', async () => {
    await apply({ ...ground, ...noFade });
    const { map } = grounded().material;

    expect(map).toBe(controller._authoredEquirect);
    expect(map.isCubeTexture).toBeFalsy();
  });

  it('matches the background when sky offset and fades are baked', async () => {
    await apply({ ...ground, skyboxSkyOffset: 300 });
    const first = grounded().material.map;
    expect(first).toBe(controller.scene.background);

    await apply({ ...ground, skyboxSkyOffset: 310 });

    expect(grounded().material.map).toBe(controller.scene.background);
    expect(grounded().material.map).not.toBe(first);
  });

  it('still uses the panorama when the background is a colour', async () => {
    await apply({ ...ground, backgroundType: 'color' });
    expect(grounded().material.map).toBe(controller._authoredEquirect);
  });
});
