import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { suppressFog } from '../runtime/viewport/fogSuppress.js';

describe('suppressFog', () => {
  it('zeroes exponential fog and restores it, keeping the same object', () => {
    const fog = new THREE.FogExp2(0x112233, 0.02);
    const restore = suppressFog(fog);
    expect(fog.density).toBe(0);
    restore();
    expect(fog.density).toBe(0.02);
  });

  it('pushes linear fog out past any camera far plane and restores it', () => {
    const fog = new THREE.Fog(0x112233, 5, 40);
    const restore = suppressFog(fog);
    expect(fog.near).toBeGreaterThan(1e6);
    expect(fog.far).toBeGreaterThan(fog.near);
    restore();
    expect([fog.near, fog.far]).toEqual([5, 40]);
  });

  it('does nothing when there is no fog', () => {
    expect(suppressFog(null)).toBeNull();
    expect(suppressFog(undefined)).toBeNull();
  });

  it('multi-pane render keeps one fog object (no per-pane null swap) and always restores', () => {
    const src = readFileSync(
      new URL('../runtime/sceneView/viewportRendering.js', import.meta.url),
      'utf8',
    );
    expect(src).toContain('suppressFog(authoredFog)');
    expect(src).not.toContain('wantFog ? authoredFog : null');
    // Restored both after each pane and in the outer finally.
    expect((src.match(/clearFogSuppression\(\)/g) || []).length).toBeGreaterThanOrEqual(2);
  });
});
