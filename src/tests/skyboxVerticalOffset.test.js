import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import {
  SKYBOX_OFFSET_EU_PER_V,
  SKYBOX_OFFSET_V_LIMIT,
  SKY_OFFSET_EFFECTIVE_LIMIT_EU,
} from '../core/skyOffset.js';
import { skyboxOffsetVShift } from '../runtime/skyboxVerticalOffset.js';
import { WorldEnvironmentController } from '../runtime/WorldEnvironmentController.js';
import { loadEnvironmentEquirect } from '../runtime/environmentMapCache.js';
import { worldSceneWithSkybox } from '../skybox/skyboxWorldScene.js';
import { normalizeWorldScene } from '../core/World.js';
import { createSkyboxDefinition } from '../skybox/SkyboxDefinition.js';
import { createFakeRenderer } from './helpers/fakeRenderer.js';

// Image decode and PMREM need a browser and WebGL; the controller itself is real.
vi.mock('../runtime/studioEnvironment.js', () => ({ installStudioEnvironment: () => null }));
vi.mock('../runtime/environmentMapCache.js', () => ({
  loadEnvironmentEquirect: vi.fn(),
  buildPmremFromEquirect: () => {
    const texture = { uuid: 'lighting' };
    return { texture, dispose: () => {} };
  },
  disposePmremTarget: (target) => target?.dispose?.(),
}));

let panorama;
let renderer;
let controller;

beforeEach(() => {
  panorama = new THREE.Texture();
  panorama.mapping = THREE.EquirectangularReflectionMapping;
  loadEnvironmentEquirect.mockReset();
  loadEnvironmentEquirect.mockImplementation(async () => panorama);
  renderer = createFakeRenderer();
  controller = new WorldEnvironmentController(renderer, new THREE.Scene());
  controller.setAssetUrlResolver((id) => `/${id}.hdr`);
});

afterEach(() => {
  controller.dispose();
});

async function applySky(patch = {}) {
  controller.apply({ backgroundType: 'environment', environmentAssetId: 'tex_hdr', ...patch });
  await Promise.resolve();
}

const background = () => controller.scene.background;
const bakeMaterials = () => renderer.render.mock.calls.map(([mesh]) => mesh.material);

describe('skybox vertical offset', () => {
  it('maps editor-unit Offset to a panorama shift and leaves yaw-only rotation', () => {
    expect(skyboxOffsetVShift(0)).toBe(0);
    expect(skyboxOffsetVShift(SKYBOX_OFFSET_EU_PER_V / 4)).toBeCloseTo(-0.25);
    expect(skyboxOffsetVShift(-SKYBOX_OFFSET_EU_PER_V / 4)).toBeCloseTo(0.25);
    expect(skyboxOffsetVShift(20000)).toBe(-SKYBOX_OFFSET_V_LIMIT);
    expect(skyboxOffsetVShift(-20000)).toBe(SKYBOX_OFFSET_V_LIMIT);
    expect(SKY_OFFSET_EFFECTIVE_LIMIT_EU).toBe(1800);

    const scene = normalizeWorldScene({
      skyboxAssetId: 'sky_w',
      skyboxRotation: 15,
      skyboxOffset: 400,
    });
    const applied = worldSceneWithSkybox(scene, createSkyboxDefinition({
      id: 'sky_w', imageAssetId: 'tex_hdr', rotation: 10,
    }));
    expect(applied.backgroundRotation).toEqual({ x: 0, y: 25, z: 0 });
    expect(applied.environmentRotation).toEqual({ x: 0, y: 25, z: 0 });
    expect(applied.skyboxOffset).toBe(400);
    expect(normalizeWorldScene({ skyboxSkyOffset: 250 }).skyboxSkyOffset).toBe(250);
  });

  it('draws the sharp panorama at Sky offset 0 and ignores Objects offset', async () => {
    await applySky({ skyboxOffset: -440, skyboxSkyOffset: 0 });

    expect(background().source).toBe(panorama.source);
    expect(controller.activeEnvironment.uuid).toBe('lighting');
    expect(renderer.render).not.toHaveBeenCalled();
  });

  it('draws the shifted panorama when Sky offset is set and frees its texture afterwards', async () => {
    await applySky({ skyboxSkyOffset: 300 });
    const shifted = background();
    expect(shifted.source).not.toBe(panorama.source);
    expect(controller.activeEnvironment.uuid).toBe('lighting');
    // three drops the cube map it built from a background on the texture's dispose event.
    const freed = vi.fn();
    shifted.addEventListener('dispose', freed);

    await applySky({ skyboxSkyOffset: 0 });

    expect(freed).toHaveBeenCalled();
    expect(background().source).toBe(panorama.source);
  });

  it('bakes every offset with one material and releases it with the controller', async () => {
    await applySky({ skyboxSkyOffset: 300 });
    await applySky({ skyboxSkyOffset: 310 });
    await applySky({ skyboxSkyOffset: 320 });

    const materials = bakeMaterials();
    expect(materials).toHaveLength(3);
    expect(new Set(materials).size).toBe(1);
    expect(materials[0].uniforms.tSource.value).toBeNull();
    const released = vi.fn();
    materials[0].addEventListener('dispose', released);

    controller.dispose();

    expect(released).toHaveBeenCalledTimes(1);
  });

  it('shares one bake between offsets past the visible limit', async () => {
    await applySky({ skyboxSkyOffset: 2000 });
    await applySky({ skyboxSkyOffset: 5000 });

    expect(renderer.render).toHaveBeenCalledTimes(1);
  });

  it('bakes only while the background shows the panorama', async () => {
    await applySky({ backgroundType: 'color', skyboxSkyOffset: 300 });
    expect(renderer.render).not.toHaveBeenCalled();

    await applySky({ skyboxSkyOffset: 300 });
    expect(renderer.render).toHaveBeenCalledTimes(1);
  });

  it('applies the background once per sync, and at once while a new image loads', async () => {
    await applySky();
    const applyBackground = vi.spyOn(controller, '_applyBackgroundAndSky');

    await applySky();
    expect(applyBackground).toHaveBeenCalledTimes(1);

    loadEnvironmentEquirect.mockImplementation(() => new Promise(() => {}));
    await applySky({ environmentAssetId: 'tex_next', backgroundIntensity: 2 });
    expect(applyBackground).toHaveBeenCalledTimes(2);
    expect(controller.scene.backgroundIntensity).toBe(2);
    expect(background().source).toBe(panorama.source);
  });
});
