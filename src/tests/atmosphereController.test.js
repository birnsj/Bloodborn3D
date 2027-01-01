// @vitest-environment jsdom
import { describe, expect, it, beforeEach, afterEach } from 'vitest';
import * as THREE from 'three';
import {
  AtmosphereController,
  ATMOSPHERE_LAYER,
  syncCameraAtmosphereLayer,
} from '../runtime/atmosphere/AtmosphereController.js';

describe('AtmosphereController', () => {
  let scene;
  let atmosphere;

  beforeEach(() => {
    scene = new THREE.Scene();
    atmosphere = new AtmosphereController({ scene });
  });

  afterEach(() => {
    atmosphere?.dispose?.();
  });

  it('starts hidden until fog atmosphere layers are enabled', () => {
    expect(atmosphere.root.visible).toBe(false);
    atmosphere.applyFogSettings({ type: 'linear', mist: true, mistCount: 100 });
    expect(atmosphere.root.visible).toBe(true);
    expect(atmosphere._mist.visible).toBe(true);
    expect(atmosphere._mist.geometry.getAttribute('position').count).toBe(100);
  });

  it('rebuilds mist particle count when settings change', () => {
    atmosphere.applyFogSettings({ type: 'linear', mist: true, mistCount: 50 });
    expect(atmosphere._mist.geometry.getAttribute('position').count).toBe(50);
    atmosphere.applyFogSettings({ type: 'linear', mist: true, mistCount: 200 });
    expect(atmosphere._mist.geometry.getAttribute('position').count).toBe(200);
  });

  it('keeps mist in world space when the camera moves', () => {
    atmosphere.applyFogSettings({ type: 'linear', mist: true, mistCount: 40, mistSpeed: 0 });
    const cam = new THREE.PerspectiveCamera(60, 1, 0.1, 100);
    cam.position.set(0, 0, 0);
    atmosphere.update(cam, 0);
    const before = Float32Array.from(atmosphere._mist.geometry.getAttribute('position').array);
    cam.position.set(3, 0, 0);
    atmosphere.update(cam, 0);
    const after = atmosphere._mist.geometry.getAttribute('position').array;
    // Camera-glued mist would shift every particle by the camera delta (+3 on X).
    let gluedCount = 0;
    const n = before.length / 3;
    for (let i = 0; i < n; i += 1) {
      if (Math.abs(after[i * 3] - (before[i * 3] + 3)) < 1e-4) gluedCount += 1;
    }
    expect(gluedCount).toBe(0);
  });

  it('hides atmosphere when perspectiveVisible is false', () => {
    atmosphere.applyFogSettings({ type: 'exp2', mist: true, noise: true });
    expect(atmosphere.root.visible).toBe(true);
    atmosphere.setPerspectiveVisible(false);
    expect(atmosphere.root.visible).toBe(false);
    atmosphere.setPerspectiveVisible(true);
    expect(atmosphere.root.visible).toBe(true);
  });

  it('setPaneMistVisible hides mist particles without killing noise layers', () => {
    atmosphere.applyFogSettings({ type: 'linear', mist: true, noise: true, mistCount: 20 });
    expect(atmosphere._mist.visible).toBe(true);
    expect(atmosphere.root.visible).toBe(true);
    atmosphere.setPaneMistVisible(false);
    expect(atmosphere._mist.visible).toBe(false);
    expect(atmosphere.root.visible).toBe(true);
    atmosphere.setPaneMistVisible(true);
    expect(atmosphere._mist.visible).toBe(true);
  });

  it('setPaneMistVisible(false) hides root when mist is the only atmosphere layer', () => {
    atmosphere.applyFogSettings({ type: 'linear', mist: true, mistCount: 10 });
    expect(atmosphere.root.visible).toBe(true);
    atmosphere.setPaneMistVisible(false);
    expect(atmosphere.root.visible).toBe(false);
    expect(atmosphere._mist.visible).toBe(false);
  });

  it('keeps atmosphere meshes on a dedicated layer for ortho masking', () => {
    atmosphere.applyFogSettings({
      type: 'linear',
      mist: true,
      noise: true,
      volumetric: true,
      mistCount: 10,
    });
    expect(atmosphere.root.layers.isEnabled(ATMOSPHERE_LAYER)).toBe(true);
    expect(atmosphere.root.layers.isEnabled(0)).toBe(false);
    expect(atmosphere._volumeMesh.layers.isEnabled(ATMOSPHERE_LAYER)).toBe(true);
    const persp = new THREE.PerspectiveCamera();
    const ortho = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 10);
    syncCameraAtmosphereLayer(persp, true);
    syncCameraAtmosphereLayer(ortho, false);
    expect(persp.layers.isEnabled(ATMOSPHERE_LAYER)).toBe(true);
    expect(ortho.layers.isEnabled(ATMOSPHERE_LAYER)).toBe(false);
  });

  it('shows noise sheets when noise is on without volumetric', () => {
    atmosphere.applyFogSettings({ type: 'linear', noise: true, volumetric: false });
    expect(atmosphere._noiseSheets.some((s) => s.visible)).toBe(true);
    expect(atmosphere._volumeMesh.visible).toBe(false);
  });

  it('draws fog noise sheets at a readable opacity and stretches the pattern', () => {
    atmosphere.applyFogSettings({ type: 'linear', noise: true, noiseStrength: 0.38 });
    expect(atmosphere._noiseMat.uniforms.uOpacity.value).toBeGreaterThan(0.6);
    expect(atmosphere._noiseMat.uniforms.uStrength.value).toBeCloseTo(0.38);
    expect(atmosphere._noiseMat.fragmentShader).toContain('fogNoise');
    expect(atmosphere._volumeMat.fragmentShader).toContain('fogNoise');
    expect(atmosphere._volumeMat.fragmentShader).toContain('1.0 + uNoiseStrength');
    expect(atmosphere._volumeMat.fragmentShader).not.toContain('uNoiseStrength * 0.5');
    expect(atmosphere._noiseMat.fragmentShader).toContain('uNoiseContrast');
    expect(atmosphere._noiseMat.fragmentShader).toContain('uNoiseCoverage');
    expect(atmosphere._volumeMat.fragmentShader).toContain('uNoiseOpacity');
  });

  it('applies authored fog noise opacity, contrast, coverage, and sheet size', () => {
    atmosphere.applyFogSettings({
      type: 'linear',
      noise: true,
      noiseOpacity: 0.4,
      noiseContrast: 3.1,
      noiseCoverage: 0.8,
      noiseSheetSize: 20,
      noiseFollowLag: 0.5,
    });
    expect(atmosphere._noiseMat.uniforms.uOpacity.value).toBeCloseTo(0.4);
    expect(atmosphere._noiseMat.uniforms.uNoiseContrast.value).toBeCloseTo(3.1);
    expect(atmosphere._noiseMat.uniforms.uNoiseCoverage.value).toBeCloseTo(0.8);
    expect(atmosphere._volumeMat.uniforms.uNoiseOpacity.value).toBeCloseTo(0.4);
    expect(atmosphere._noiseSheets[0].geometry.parameters.width).toBeCloseTo(20);
    expect(atmosphere._noiseSheets[0].geometry.parameters.height).toBeCloseTo(20 * 11 / 16);
    expect(atmosphere._fog.noiseFollowLag).toBeCloseTo(0.5);
  });

  it('uses volume mesh when volumetric is on and hides noise sheets', () => {
    atmosphere.applyFogSettings({
      type: 'linear',
      noise: true,
      volumetric: true,
      volumetricExtent: 10,
    });
    expect(atmosphere._volumeMesh.visible).toBe(true);
    expect(atmosphere._noiseSheets.every((s) => !s.visible)).toBe(true);
  });

  it('keeps unlit volumetric defaults until light shafts are enabled', () => {
    atmosphere.applyFogSettings({ type: 'linear', volumetric: true, volumetricSteps: 12 });
    expect(atmosphere._volumeMat.uniforms.uLightShafts.value).toBe(0);
    expect(atmosphere._volumeMat.uniforms.uSteps.value).toBe(12);
    atmosphere.setVolumetricStepsCap(8);
    atmosphere.applyFogSettings({
      type: 'linear',
      volumetric: true,
      volumetricSteps: 16,
      volumetricLight: true,
      volumetricLightIntensity: 1.5,
    });
    expect(atmosphere._volumeMat.uniforms.uLightShafts.value).toBe(1);
    expect(atmosphere._volumeMat.uniforms.uShaftIntensity.value).toBe(1.5);
    expect(atmosphere._volumeMat.uniforms.uSteps.value).toBe(8);
  });

  it('update early-outs when root is hidden', () => {
    const cam = new THREE.PerspectiveCamera(60, 1, 0.1, 100);
    atmosphere.applyFogSettings({ type: 'none' });
    expect(atmosphere.root.visible).toBe(false);
    atmosphere.update(cam, 0.016);
    // no throw
  });

  it('captureDepth is a no-op without a renderer when layers are off', () => {
    atmosphere.applyFogSettings({ type: 'none' });
    atmosphere.captureDepth(null, null);
    expect(atmosphere._depthReady).toBe(false);
  });

  it('scales the depth prepass viewport by pixel ratio so fog occlusion matches the canvas', () => {
    atmosphere.applyFogSettings({ type: 'linear', volumetric: true });
    const viewports = [];
    const scissors = [];
    const renderer = {
      getPixelRatio: () => 1.5,
      getDrawingBufferSize: (target) => target.set(900, 600),
      getRenderTarget: () => null,
      getViewport: (target) => target.set(10, 20, 400, 300),
      getScissor: (target) => target.set(10, 20, 400, 300),
      getScissorTest: () => true,
      setRenderTarget: () => {},
      setViewport: (...args) => {
        const v = args[0]?.isVector4 ? args[0] : { x: args[0], y: args[1], z: args[2], w: args[3] };
        viewports.push([v.x, v.y, v.z, v.w]);
      },
      setScissor: (...args) => {
        const v = args[0]?.isVector4 ? args[0] : { x: args[0], y: args[1], z: args[2], w: args[3] };
        scissors.push([v.x, v.y, v.z, v.w]);
      },
      setScissorTest: () => {},
      clear: () => {},
      render: () => {},
    };
    const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 100);
    atmosphere.captureDepth(renderer, camera);
    expect(atmosphere._depthReady).toBe(true);
    expect(viewports[0]).toEqual([15, 30, 600, 450]);
    expect(scissors[0]).toEqual([15, 30, 600, 450]);
    // Canvas restore keeps the pane viewport in CSS pixels.
    expect(viewports.at(-1)).toEqual([10, 20, 400, 300]);
    expect(scissors.at(-1)).toEqual([10, 20, 400, 300]);
  });

  it('dispose removes root from the scene', () => {
    expect(scene.children.includes(atmosphere.root)).toBe(true);
    atmosphere.dispose();
    expect(scene.children.includes(atmosphere.root)).toBe(false);
  });
});
