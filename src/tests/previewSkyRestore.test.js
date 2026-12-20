import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';

const equirect = { isTexture: true, uuid: 'sky-equirect' };
const pmremTexture = { isTexture: true, uuid: 'sky-pmrem' };

vi.mock('../runtime/environmentMapCache.js', () => ({
  loadEnvironmentEquirect: vi.fn(async () => equirect),
  buildPmremFromEquirect: vi.fn(() => ({ texture: pmremTexture, dispose: vi.fn() })),
  disposePmremTarget: vi.fn(),
}));

import { applySkyboxDefinition, setPreviewSkyLibrary } from '../runtime/previewSky.js';
import { createSkyboxDefinition } from '../skybox/SkyboxDefinition.js';

async function flushSkyLoad() {
  await Promise.resolve();
  await Promise.resolve();
}

describe('previewSky restore', () => {
  beforeEach(() => {
    setPreviewSkyLibrary([], (id) => (id === 'tex_studio_hdr' ? '/assets/studio.hdr' : null));
  });

  it('puts the loaded HDR back after a world sync replaces the scene background', async () => {
    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#0e1218');
    const def = createSkyboxDefinition({
      id: 'sky_studio_hdr',
      name: 'Studio HDR',
      imageAssetId: 'tex_studio_hdr',
      exposure: 1.25,
    });
    const handle = applySkyboxDefinition({}, scene, def);
    await flushSkyLoad();
    expect(scene.background).toBe(equirect);
    expect(scene.environment).toBe(pmremTexture);

    // Same wipe Sky-scene Preview does on the first mesh drop.
    scene.background = new THREE.Color('#0e1218');
    scene.environment = null;
    handle.update(def);

    expect(scene.background).toBe(equirect);
    expect(scene.environment).toBe(pmremTexture);
    expect(scene.backgroundIntensity).toBe(1.25);
    expect(scene.environmentIntensity).toBe(1.25);
    handle.dispose();
  });
});
