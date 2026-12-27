/**
 * The renderer calls made by code under test when no WebGL context exists.
 * Tests that build a real SceneView or WorldEnvironmentController also mock
 * `runtime/studioEnvironment.js`, which needs real WebGL.
 */
import { vi } from 'vitest';
import * as THREE from 'three';

export function createFakeRenderer() {
  return {
    capabilities: { getMaxAnisotropy: () => 8 },
    shadowMap: { enabled: true, type: THREE.PCFShadowMap },
    toneMapping: THREE.ACESFilmicToneMapping,
    toneMappingExposure: 0.95,
    outputColorSpace: THREE.SRGBColorSpace,
    autoClear: true,
    getRenderTarget: () => null,
    setRenderTarget: vi.fn(),
    render: vi.fn(),
  };
}
