import { describe, expect, it } from 'vitest';
import { SSRBlurShader, SSRShader } from 'three/addons/shaders/SSRShader.js';
import {
  patchSsrBlurFragment,
  patchSsrFragment,
  SSR_BLUR_SHADER,
  SSR_SHADER,
  SSR_MAX_RADIANCE,
} from '../runtime/postprocessing/ssrShaders.js';
import { ssrReflectivity } from '../runtime/postprocessing/SSRPass.js';

describe('SSR quality fixes', () => {
  it('patches Three SSR shaders (throws if a Three upgrade changes the source)', () => {
    expect(SSR_SHADER.fragmentShader).toContain('float op=opacity*reflectMask;');
    expect(SSR_SHADER.fragmentShader).toContain('maxRadiance/max(rcLum,1e-4)');
    expect(SSR_SHADER.fragmentShader).toContain('smoothstep(0.,max(edgeFade,1e-4)');
    expect(SSR_SHADER.uniforms.maxRadiance.value).toBe(SSR_MAX_RADIANCE);
    expect(() => patchSsrFragment('void main(){}')).toThrow(/patch target/);
    expect(() => patchSsrBlurFragment('void main(){}')).toThrow(/patch target/);
  });

  it('leaves Three\'s own shader objects untouched', () => {
    expect(SSRShader.fragmentShader).not.toContain('reflectMask');
    expect(SSRBlurShader.fragmentShader).not.toContain('max(a,1e-4)');
  });

  it('blur no longer divides by a zero alpha (NaN speckle)', () => {
    expect(SSR_BLUR_SHADER.fragmentShader).toContain(')/max(a,1e-4);');
    expect(SSR_BLUR_SHADER.fragmentShader).not.toMatch(/coeSide\)\/a;/);
  });

  it('reflectivity is full when glossy, fades to zero at the roughness gate', () => {
    expect(ssrReflectivity(0.05, 0.3)).toBe(1);
    expect(ssrReflectivity(0.15, 0.3)).toBe(1);
    const mid = ssrReflectivity(0.22, 0.3);
    expect(mid).toBeGreaterThan(0);
    expect(mid).toBeLessThan(1);
    expect(ssrReflectivity(0.3, 0.3)).toBeCloseTo(0, 5);
    expect(ssrReflectivity(0.31, 0.3)).toBe(0);
    expect(ssrReflectivity(NaN, 0.3)).toBe(0);
    expect(ssrReflectivity(0.2, 0)).toBe(0);
  });
});
