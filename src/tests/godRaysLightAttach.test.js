import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { Actor } from '../core/Actor.js';
import { World } from '../core/World.js';
import { LightComponent } from '../components/LightComponent.js';
import { PostProcessingController } from '../runtime/postprocessing/PostProcessingController.js';
import { mergePostProcessing } from '../runtime/postprocessing/postProcessingState.js';
import { SceneView } from '../runtime/SceneView.js';
import { createFakeRenderer } from './helpers/fakeRenderer.js';

vi.mock('../runtime/studioEnvironment.js', () => ({ installStudioEnvironment: () => null }));

function makeRenderer() {
  return {
    toneMapping: THREE.ACESFilmicToneMapping,
    toneMappingExposure: 0.95,
    autoClear: true,
    getPixelRatio: () => 1,
    getSize: (v) => v.set(400, 200),
    getDrawingBufferSize: (v) => v.set(400, 200),
    getViewport: (v) => v.set(0, 0, 400, 200),
    getScissor: (v) => v.set(0, 0, 400, 200),
    getScissorTest: () => false,
    getRenderTarget: () => null,
    setViewport: vi.fn(),
    setScissor: vi.fn(),
    setScissorTest: vi.fn(),
    setRenderTarget: vi.fn(),
    getContext: () => ({ getContextAttributes: () => ({ alpha: true }) }),
  };
}

function godRaysSettings() {
  return mergePostProcessing(null, {
    enabled: true,
    effects: {
      godRays: {
        enabled: true,
        lightActorId: 'sun',
        density: 0.8,
        decay: 0.95,
        weight: 0.6,
        exposure: 1.2,
        clampMax: 2,
        samples: 100,
        blur: true,
        kernelSize: 'MEDIUM',
      },
    },
  });
}

function makeLightMesh() {
  return new THREE.Mesh(
    new THREE.SphereGeometry(0.15, 8, 8),
    new THREE.MeshBasicMaterial({ color: 0xffffff }),
  );
}

describe('God Rays attach after the light mesh exists', () => {
  let renderer;
  let scene;
  let ctrl;
  let lights;

  beforeEach(() => {
    renderer = makeRenderer();
    scene = new THREE.Scene();
    lights = [];
    ctrl = null;
  });

  afterEach(() => {
    ctrl?.dispose();
    for (const mesh of lights) {
      mesh.geometry?.dispose?.();
      mesh.material?.dispose?.();
    }
  });

  it('resolves the God Rays light mesh before post-processing is applied', () => {
    const view = new SceneView({ editMode: true, sharedRenderer: createFakeRenderer() });
    const world = new World({ name: 'god-rays-order' });
    const sun = new Actor({ name: 'Sun' });
    sun.addComponent(new LightComponent({ lightType: 'directional', intensity: 1 }));
    world.addActor(sun);
    world.postProcessing = mergePostProcessing(world.postProcessing, {
      enabled: true,
      effects: { godRays: { enabled: true, lightActorId: sun.id } },
    });

    const seen = [];
    const apply = view.applyPostProcessing.bind(view);
    view.applyPostProcessing = (settings) => {
      const lightId = settings?.effects?.godRays?.lightActorId;
      seen.push({
        hasActor: Boolean(lightId && view._actorMeshes.has(lightId)),
        lightMesh: lightId ? view._resolveLightMeshForPost(lightId) : null,
      });
      return apply(settings);
    };

    view.syncFromWorld(world);
    expect(seen.length).toBeGreaterThan(0);
    expect(seen[0].hasActor).toBe(true);
    expect(seen[0].lightMesh).toBeTruthy();

    seen.length = 0;
    const lamp = new Actor({ name: 'Lamp' });
    lamp.addComponent(new LightComponent({ lightType: 'point', intensity: 1 }));
    world.addActor(lamp);
    world.postProcessing = mergePostProcessing(world.postProcessing, {
      effects: { godRays: { lightActorId: lamp.id } },
    });
    view.syncIncremental(world);
    expect(seen.length).toBeGreaterThan(0);
    expect(seen.at(-1).hasActor).toBe(true);
    expect(seen.at(-1).lightMesh).toBeTruthy();
    view.dispose();
  });

  it('attaches God Rays when the referenced light mesh becomes available', () => {
    let light = null;
    ctrl = new PostProcessingController({
      renderer,
      scene,
      resolveLightMesh: () => light,
    });
    const rebuild = vi.spyOn(ctrl, '_rebuild');
    const settings = godRaysSettings();

    ctrl.applySettings(settings);
    expect(ctrl._effects.has('godRays')).toBe(false);
    expect(rebuild).toHaveBeenCalledTimes(1);

    light = makeLightMesh();
    lights.push(light);
    ctrl.applySettings(settings);
    expect(ctrl._effects.has('godRays')).toBe(true);
    expect(rebuild).toHaveBeenCalledTimes(2);

    const effect = ctrl._effects.get('godRays');
    expect(effect.godRaysMaterial.density).toBeCloseTo(0.8);
    expect(effect.godRaysMaterial.decay).toBeCloseTo(0.95);
    expect(effect.godRaysMaterial.weight).toBeCloseTo(0.6);
    expect(effect.godRaysMaterial.exposure).toBeCloseTo(1.2);
    expect(effect.godRaysMaterial.samples).toBe(100);

    ctrl.applySettings(settings);
    expect(rebuild).toHaveBeenCalledTimes(2);
    expect(ctrl._effects.get('godRays')).toBe(effect);
  });

  it('rebuilds once when the light mesh is replaced, then leaves the composer alone', () => {
    let light = makeLightMesh();
    lights.push(light);
    ctrl = new PostProcessingController({
      renderer,
      scene,
      resolveLightMesh: () => light,
    });
    const rebuild = vi.spyOn(ctrl, '_rebuild');
    const settings = godRaysSettings();

    ctrl.applySettings(settings);
    expect(ctrl._effects.has('godRays')).toBe(true);
    expect(rebuild).toHaveBeenCalledTimes(1);

    light = makeLightMesh();
    lights.push(light);
    ctrl.applySettings(settings);
    expect(rebuild).toHaveBeenCalledTimes(2);
    expect(ctrl._effects.has('godRays')).toBe(true);

    ctrl.applySettings(settings);
    expect(rebuild).toHaveBeenCalledTimes(2);
  });

  it('recreates a God Rays source that was disposed with the light group', () => {
    const view = {
      _actorMeshes: new Map(),
      _resolveLightMeshForPost: SceneView.prototype._resolveLightMeshForPost,
    };
    const group = new THREE.Group();
    view._actorMeshes.set('sun', { group, godRaysMesh: null });
    const first = view._resolveLightMeshForPost('sun');
    expect(first.parent).toBe(group);
    expect(first.visible).toBe(true);
    expect(first.material.transparent).toBe(true);
    expect(first.material.depthWrite).toBe(false);
    group.remove(first);
    first.geometry.dispose();
    first.material.dispose();
    const second = view._resolveLightMeshForPost('sun');
    expect(second).not.toBe(first);
    expect(second.parent).toBe(group);
    second.geometry.dispose();
    second.material.dispose();
  });
});
