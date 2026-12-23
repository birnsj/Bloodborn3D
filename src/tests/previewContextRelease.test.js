// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';

const cached = new THREE.DataTexture(new Uint8Array(4), 1, 1);
cached.userData.bbShared = true;

vi.mock('three', async (importOriginal) => {
  const actual = await importOriginal();
  class FakeRenderer {
    constructor({ canvas } = {}) {
      this.domElement = canvas || document.createElement('canvas');
      this.dispose = vi.fn();
      this.forceContextLoss = vi.fn();
      this.setPixelRatio = vi.fn();
    }
  }
  return { ...actual, WebGLRenderer: FakeRenderer };
});

vi.mock('../runtime/environmentMapCache.js', () => ({
  loadEnvironmentEquirect: vi.fn(async () => cached),
  buildPmremFromEquirect: vi.fn(() => ({ texture: { isTexture: true }, dispose: vi.fn() })),
  disposePmremTarget: vi.fn(),
}));

import { createPreviewHost } from '../editor/preview/previewHost.js';
import { ownTextureCopy } from '../runtime/gpuResources.js';
import { applySkyboxDefinition, setPreviewSkyLibrary } from '../runtime/previewSky.js';
import { createSkyboxDefinition } from '../skybox/SkyboxDefinition.js';

const observers = [];
let frames = [];

beforeEach(() => {
  observers.length = 0;
  frames = [];
  vi.useFakeTimers();
  vi.stubGlobal('ResizeObserver', class {
    constructor() {
      this.observe = vi.fn();
      this.disconnect = vi.fn();
      observers.push(this);
    }
  });
  vi.stubGlobal('requestAnimationFrame', (fn) => frames.push(fn));
  vi.stubGlobal('cancelAnimationFrame', vi.fn());
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  document.body.innerHTML = '';
});

function mountedContainer() {
  const container = document.createElement('div');
  document.body.appendChild(container);
  return container;
}

describe('preview host teardown', () => {
  it('frees owned things newest first, removes its canvas and releases the context', () => {
    const container = mountedContainer();
    const host = createPreviewHost({ container });
    const order = [];
    host.own(() => order.push('first'));
    host.own({ dispose: () => order.push('second') });
    host.observeResize(container, () => {});
    expect(container.children).toHaveLength(1);

    host.dispose();
    host.dispose();

    expect(order).toEqual(['second', 'first']);
    expect(observers[0].disconnect).toHaveBeenCalledTimes(1);
    expect(container.children).toHaveLength(0);
    expect(host.renderer.dispose).toHaveBeenCalledTimes(1);
    vi.runAllTimers();
    expect(host.renderer.forceContextLoss).toHaveBeenCalledTimes(1);
  });

  it('still disposes the renderer when one owned thing throws', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const host = createPreviewHost({ container: mountedContainer() });
    const earlier = vi.fn();
    host.own(earlier);
    host.own(() => { throw new Error('boom'); });
    host.dispose();
    expect(earlier).toHaveBeenCalled();
    expect(host.renderer.dispose).toHaveBeenCalled();
    warn.mockRestore();
  });

  it('keeps the context of a canvas that stays on the page or was taken over', () => {
    const canvas = document.createElement('canvas');
    document.body.appendChild(canvas);
    const onPage = createPreviewHost({ canvas });
    onPage.dispose();
    vi.runAllTimers();
    expect(onPage.renderer.forceContextLoss).not.toHaveBeenCalled();

    const old = createPreviewHost({ canvas });
    old.dispose();
    createPreviewHost({ canvas });
    canvas.remove();
    vi.runAllTimers();
    expect(old.renderer.forceContextLoss).not.toHaveBeenCalled();
  });

  it('runs frames with a capped step until disposed', () => {
    const host = createPreviewHost({ container: mountedContainer() });
    const steps = [];
    const now = vi.spyOn(performance, 'now').mockReturnValue(0);
    host.loop((dt) => steps.push(dt));
    now.mockReturnValue(5000);
    frames.shift()();
    expect(steps).toEqual([0.05]);
    host.dispose();
    frames.shift()();
    expect(steps).toHaveLength(1);
    now.mockRestore();
  });
});

describe('cached textures in a preview', () => {
  it('copies a shared texture into one the renderer owns', () => {
    const copy = ownTextureCopy(cached);
    expect(copy).not.toBe(cached);
    expect(copy.source).toBe(cached.source);
    expect(copy.userData.bbShared).toBe(false);
    expect(cached.userData.bbShared).toBe(true);
  });

  it('draws its own sky copy and disposes it, leaving the cached one alone', async () => {
    setPreviewSkyLibrary([], () => '/assets/studio.hdr');
    const cachedDisposed = vi.fn();
    cached.addEventListener('dispose', cachedDisposed);
    const scene = new THREE.Scene();
    const handle = applySkyboxDefinition({}, scene, createSkyboxDefinition({
      id: 'sky_studio_hdr',
      name: 'Studio HDR',
      imageAssetId: 'tex_studio_hdr',
    }));
    await Promise.resolve();
    await Promise.resolve();

    const background = scene.background;
    expect(background).not.toBe(cached);
    expect(background.source).toBe(cached.source);
    const copyDisposed = vi.fn();
    background.addEventListener('dispose', copyDisposed);
    handle.dispose();
    expect(copyDisposed).toHaveBeenCalledTimes(1);
    expect(cachedDisposed).not.toHaveBeenCalled();
  });
});
