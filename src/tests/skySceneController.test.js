import { describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { SkySceneBackdrop } from '../runtime/skyScene/SkySceneBackdrop.js';
import { SkySceneController } from '../runtime/skyScene/SkySceneController.js';
import { DEFAULT_SKYBOX_LIGHTING } from '../skybox/SkyboxDefinition.js';

const SKY_LEVEL = JSON.parse(readFileSync(
  new URL('../../public/assets/Engine Content/Skyboxes/test-sky-ring.json', import.meta.url),
  'utf8',
));

/** A sky view stand-in: records what the controller asks of it. */
function fakeViewFactory() {
  const views = [];
  const createView = () => {
    const view = {
      scene: new THREE.Scene(),
      setAssetResolver: vi.fn(),
      syncFromWorld: vi.fn(),
      dispose: vi.fn(),
    };
    views.push(view);
    return view;
  };
  return { views, createView };
}

/** A fetch whose resolution the test controls. */
function deferredFetch() {
  const pending = [];
  const fetchLevelData = vi.fn(() => new Promise((resolve, reject) => pending.push({ resolve, reject })));
  return { pending, fetchLevelData };
}

const flush = () => new Promise((r) => setTimeout(r, 0));

describe('sky scene controller', () => {
  it('loads the sky level, hands its scene to the backdrop and applies parallax', async () => {
    const backdrop = new SkySceneBackdrop();
    const { views, createView } = fakeViewFactory();
    const fetchLevelData = vi.fn(async () => structuredClone(SKY_LEVEL));
    const controller = new SkySceneController({ backdrop, createView, fetchLevelData, warn: vi.fn() });
    const resolver = { getSkyboxDefinition: () => null };
    controller.setAssetResolver(resolver);

    controller.setTarget({ levelName: 'test-sky-ring', parallaxScale: 0.5 });
    await flush();

    expect(fetchLevelData).toHaveBeenCalledWith('/assets/Engine%20Content/Skyboxes/test-sky-ring.json');
    expect(views).toHaveLength(1);
    expect(views[0].setAssetResolver).toHaveBeenCalledWith(resolver);
    expect(views[0].syncFromWorld).toHaveBeenCalledTimes(1);
    expect(backdrop.scene).toBe(views[0].scene);
    expect(backdrop.active).toBe(true);
    expect(backdrop.parallaxScale).toBe(0.5);
  });

  it('does not reload the same sky level, but still updates parallax', async () => {
    const backdrop = new SkySceneBackdrop();
    const { views, createView } = fakeViewFactory();
    const fetchLevelData = vi.fn(async () => structuredClone(SKY_LEVEL));
    const controller = new SkySceneController({ backdrop, createView, fetchLevelData, warn: vi.fn() });

    controller.setTarget({ levelName: 'test-sky-ring', parallaxScale: 0 });
    await flush();
    controller.setTarget({ levelName: 'test-sky-ring', parallaxScale: 0.3 });
    await flush();

    expect(fetchLevelData).toHaveBeenCalledTimes(1);
    expect(views).toHaveLength(1);
    expect(views[0].dispose).not.toHaveBeenCalled();
    expect(backdrop.parallaxScale).toBe(0.3);
  });

  it('disposes the sky view when the target is cleared', async () => {
    const backdrop = new SkySceneBackdrop();
    const { views, createView } = fakeViewFactory();
    const controller = new SkySceneController({
      backdrop,
      createView,
      fetchLevelData: async () => structuredClone(SKY_LEVEL),
      warn: vi.fn(),
    });

    controller.setTarget({ levelName: 'test-sky-ring', parallaxScale: 0 });
    await flush();
    controller.setTarget(null);

    expect(views[0].dispose).toHaveBeenCalledTimes(1);
    expect(backdrop.active).toBe(false);
    expect(backdrop.scene).toBe(backdrop._ownScene);
  });

  it('drops a load that finishes after the target has changed, without attaching it', async () => {
    const backdrop = new SkySceneBackdrop();
    const { views, createView } = fakeViewFactory();
    const { pending, fetchLevelData } = deferredFetch();
    const controller = new SkySceneController({ backdrop, createView, fetchLevelData, warn: vi.fn() });

    controller.setTarget({ levelName: 'test-sky-ring', parallaxScale: 0 });
    controller.setTarget(null);
    pending[0].resolve(structuredClone(SKY_LEVEL));
    await flush();

    expect(views).toHaveLength(0);
    expect(backdrop.active).toBe(false);
  });

  it('disposes the attached view when the sky level changes', async () => {
    const backdrop = new SkySceneBackdrop();
    const { views, createView } = fakeViewFactory();
    const { pending, fetchLevelData } = deferredFetch();
    const controller = new SkySceneController({ backdrop, createView, fetchLevelData, warn: vi.fn() });

    controller.setTarget({ levelName: 'test-sky-ring', parallaxScale: 0 });
    pending[0].resolve(structuredClone(SKY_LEVEL));
    await flush();
    expect(views).toHaveLength(1);
    expect(backdrop.active).toBe(true);

    controller.setTarget({ levelName: 'other-sky', parallaxScale: 0 });
    expect(views[0].dispose).toHaveBeenCalledTimes(1);
    expect(backdrop.active).toBe(false);
  });

  it('refuses a sky level that holds a Skybox actor, and warns', async () => {
    const backdrop = new SkySceneBackdrop();
    const { views, createView } = fakeViewFactory();
    const warn = vi.fn();
    const withSkybox = structuredClone(SKY_LEVEL);
    withSkybox.actors.push({
      id: 'actor_nested_skybox',
      name: 'Skybox',
      transform: { position: { x: 0, y: 0, z: 0 }, rotation: { x: 0, y: 0, z: 0 }, scale: { x: 1, y: 1, z: 1 } },
      tags: ['environment', 'skybox'],
      components: [{ id: 'comp_nested', type: 'Environment', enabled: true, envType: 'skybox', skyboxAssetId: 'sky_day' }],
    });
    const controller = new SkySceneController({
      backdrop,
      createView,
      fetchLevelData: async () => withSkybox,
      warn,
    });

    controller.setTarget({ levelName: 'test-sky-ring', parallaxScale: 0 });
    await flush();

    expect(views).toHaveLength(0);
    expect(backdrop.active).toBe(false);
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it('warns and shows nothing when the sky level cannot be fetched', async () => {
    const backdrop = new SkySceneBackdrop();
    const { views, createView } = fakeViewFactory();
    const warn = vi.fn();
    const controller = new SkySceneController({
      backdrop,
      createView,
      fetchLevelData: async () => { throw new Error('HTTP 404'); },
      warn,
    });

    controller.setTarget({ levelName: 'missing-sky', parallaxScale: 0 });
    await flush();

    expect(views).toHaveLength(0);
    expect(backdrop.active).toBe(false);
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it('adds the Skybox lights to the sky scene only while the lighting is on, without reloading', async () => {
    const backdrop = new SkySceneBackdrop();
    const { views, createView } = fakeViewFactory();
    const fetchLevelData = vi.fn(async () => structuredClone(SKY_LEVEL));
    const controller = new SkySceneController({ backdrop, createView, fetchLevelData, warn: vi.fn() });
    const lighting = { ...DEFAULT_SKYBOX_LIGHTING, keyIntensity: 2 };
    const skyLights = () => views[0].scene.getObjectByName('SkySceneLights');

    controller.setTarget({ levelName: 'test-sky-ring', parallaxScale: 0, lighting: null, rotation: 0 });
    await flush();
    expect(skyLights()).toBeUndefined();

    // Turning the lighting on adds the lights to the loaded view; ambient, key, fill, rim.
    controller.setTarget({ levelName: 'test-sky-ring', parallaxScale: 0, lighting, rotation: 0 });
    expect(skyLights().children).toHaveLength(4);
    expect(skyLights().children[1].intensity).toBe(2);

    // A new intensity updates the same lights.
    controller.setTarget({ levelName: 'test-sky-ring', parallaxScale: 0, lighting: { ...lighting, keyIntensity: 3 }, rotation: 0 });
    expect(skyLights().children[1].intensity).toBe(3);
    expect(fetchLevelData).toHaveBeenCalledTimes(1);

    controller.setTarget({ levelName: 'test-sky-ring', parallaxScale: 0, lighting: null, rotation: 0 });
    expect(skyLights()).toBeUndefined();
    expect(views[0].dispose).not.toHaveBeenCalled();
  });

  it('dispose() removes the sky scene and ignores a load still in flight', async () => {
    const backdrop = new SkySceneBackdrop();
    const { views, createView } = fakeViewFactory();
    const { pending, fetchLevelData } = deferredFetch();
    const controller = new SkySceneController({ backdrop, createView, fetchLevelData, warn: vi.fn() });

    controller.setTarget({ levelName: 'test-sky-ring', parallaxScale: 0 });
    controller.dispose();
    pending[0].resolve(structuredClone(SKY_LEVEL));
    await flush();

    expect(views).toHaveLength(0);
    expect(backdrop.active).toBe(false);
  });
});
