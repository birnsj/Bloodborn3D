import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import {
  PostProcessingController,
  postToneModeForThree,
} from '../runtime/postprocessing/PostProcessingController.js';
import { ExposureEffect } from '../runtime/postprocessing/ExposureEffect.js';
import { EFFECT_DEFINITIONS, EFFECT_CATEGORIES } from '../core/postprocessing/effectRegistry.js';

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

describe('Tone mapping authority: World Settings -> Renderer', () => {
  let renderer;
  let ctrl;

  beforeEach(() => {
    renderer = makeRenderer();
    ctrl = new PostProcessingController({ renderer, scene: new THREE.Scene() });
  });

  afterEach(() => ctrl.dispose());

  it('maps every world operator onto a composer operator, and None onto no operator', () => {
    expect(postToneModeForThree(THREE.NoToneMapping)).toBeNull();
    for (const mode of [
      THREE.LinearToneMapping,
      THREE.ReinhardToneMapping,
      THREE.CineonToneMapping,
      THREE.ACESFilmicToneMapping,
      THREE.AgXToneMapping,
      THREE.NeutralToneMapping,
    ]) {
      expect(postToneModeForThree(mode)).not.toBeNull();
    }
    // Distinct operators must stay distinct.
    const all = [
      THREE.LinearToneMapping,
      THREE.ReinhardToneMapping,
      THREE.CineonToneMapping,
      THREE.ACESFilmicToneMapping,
      THREE.AgXToneMapping,
      THREE.NeutralToneMapping,
    ].map(postToneModeForThree);
    expect(new Set(all).size).toBe(all.length);
  });

  it('post-processing enabled with no composer keeps the world operator and exposure', () => {
    ctrl.setWorldToneMapping(THREE.NeutralToneMapping, 1.4);
    // A saved post-processing exposure / tone mapping must not win.
    ctrl.applySettings({
      enabled: true,
      exposure: 3,
      effects: { toneMapping: { enabled: true, mode: 'REINHARD' } },
    });
    expect(ctrl.isActive).toBe(false);
    expect(renderer.toneMapping).toBe(THREE.NeutralToneMapping);
    expect(renderer.toneMappingExposure).toBe(1.4);
  });

  it('post-processing disabled hands the renderer the world values, not a hard-coded ACES', () => {
    ctrl.setWorldToneMapping(THREE.AgXToneMapping, 0.7);
    ctrl.applySettings({ enabled: false });
    expect(renderer.toneMapping).toBe(THREE.AgXToneMapping);
    expect(renderer.toneMappingExposure).toBe(0.7);
  });

  it('a later world change reaches the renderer without re-applying post-processing', () => {
    ctrl.applySettings({ enabled: true });
    ctrl.setWorldToneMapping(THREE.CineonToneMapping, 2);
    expect(renderer.toneMappingExposure).toBe(2);
  });

  it('ignores a non-finite world exposure', () => {
    ctrl.setWorldToneMapping(THREE.ACESFilmicToneMapping, Number.NaN);
    expect(Number.isFinite(renderer.toneMappingExposure)).toBe(true);
  });

  it('Post Processing no longer lists Tone Mapping as an effect to author', () => {
    expect(EFFECT_DEFINITIONS.toneMapping.authority).toBe('world');
    // Still present in the catalog so saved levels keep loading.
    const ids = EFFECT_CATEGORIES.flatMap((c) => c.effectIds);
    expect(ids).toContain('toneMapping');
  });
});

describe('ExposureEffect', () => {
  it('scales linear colour by an exposure uniform before the tone mapper', () => {
    const effect = new ExposureEffect(1.5);
    expect(effect.exposure).toBe(1.5);
    effect.exposure = 0.25;
    expect(effect.uniforms.get('exposure').value).toBe(0.25);
    expect(effect.fragmentShader).toMatch(/inputColor\.rgb\s*\*\s*exposure/);
    effect.dispose();
  });
});
