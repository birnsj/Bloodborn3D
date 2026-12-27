/**
 * Level sky Offset math. A zero Sky offset keeps the panorama Sky Works draws.
 * A non-zero Sky offset shifts that panorama in V so the horizon stays level.
 * The displayed panorama fades the top and bottom poles by the level fade sizes.
 * Object offset stays a world-Y move for sky-scene objects and the cloud sphere.
 * Runtime only: no React, no editor imports.
 */

import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { SKYBOX_OFFSET_EU_PER_V, SKYBOX_OFFSET_V_LIMIT } from '../core/skyOffset.js';
import { markOwnedGpuResource } from './gpuResources.js';
import {
  SKY_BOTTOM_FADE_DEFAULT,
  SKY_TOP_FADE_DEFAULT,
  SKY_ZENITH_FADE_SAMPLES,
  normalizeSkyFade,
  skyFadeSolid,
} from './skyZenithFade.js';

/**
 * Panorama V shift for a level Offset. Positive Offset raises the sky on screen,
 * matching a sky scene that moves up in world Y.
 * @param {number} offsetEu
 */
export function skyboxOffsetVShift(offsetEu) {
  const n = Number(offsetEu);
  if (!Number.isFinite(n) || n === 0) return 0;
  // Sampling a higher panorama V drops sky content on screen, so raise uses a negative shift.
  const shift = -n / SKYBOX_OFFSET_EU_PER_V;
  return Math.max(-SKYBOX_OFFSET_V_LIMIT, Math.min(SKYBOX_OFFSET_V_LIMIT, shift));
}

const OFFSET_VERTEX = /* glsl */`
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

const OFFSET_FRAGMENT = /* glsl */`
uniform sampler2D tSource;
uniform float uShift;
uniform float uFadeTop;
uniform float uSolidTop;
uniform float uFadeBottom;
uniform float uSolidBottom;
varying vec2 vUv;
vec3 ringColor(float ringV) {
  vec3 colour = vec3(0.0);
  for (int i = 0; i < ${SKY_ZENITH_FADE_SAMPLES}; i++) {
    float u = (float(i) + 0.5) / ${SKY_ZENITH_FADE_SAMPLES.toFixed(1)};
    colour += texture2D(tSource, vec2(u, ringV)).rgb;
  }
  return colour * ${(1 / SKY_ZENITH_FADE_SAMPLES).toFixed(6)};
}
void main() {
  // Positive shift samples higher in the panorama, so sky content drops into the view
  // and the horizon stays level.
  float v = clamp(vUv.y + uShift, 0.0, 1.0);
  vec4 texColor = texture2D(tSource, vec2(vUv.x, v));
  if (uFadeTop > 0.0) {
    // One zenith colour from the ring under the cap, so the pole is not a longitude pinch.
    float ringV = clamp((1.0 - uFadeTop) + uShift, 0.0, 1.0);
    // Reach a solid cap before the pole so cube filtering cannot pull streaks back in.
    float fade = smoothstep(1.0 - uFadeTop, 1.0 - uSolidTop, vUv.y);
    texColor.rgb = mix(texColor.rgb, ringColor(ringV), fade);
  }
  if (uFadeBottom > 0.0) {
    float ringV = clamp(uFadeBottom + uShift, 0.0, 1.0);
    float fade = 1.0 - smoothstep(uSolidBottom, uFadeBottom, vUv.y);
    texColor.rgb = mix(texColor.rgb, ringColor(ringV), fade);
  }
  gl_FragColor = texColor;
}
`;

/** Copies an equirect with the Sky-offset V shift and the zenith fade. One material and quad serve every bake. */
export class SkyboxOffsetBaker {
  constructor() {
    this._material = null;
    this._quad = null;
  }

  _ensureQuad() {
    if (this._quad) return this._quad;
    this._material = new THREE.ShaderMaterial({
      uniforms: {
        tSource: { value: null },
        uShift: { value: 0 },
        uFadeTop: { value: SKY_TOP_FADE_DEFAULT },
        uSolidTop: { value: skyFadeSolid(SKY_TOP_FADE_DEFAULT) },
        uFadeBottom: { value: SKY_BOTTOM_FADE_DEFAULT },
        uSolidBottom: { value: skyFadeSolid(SKY_BOTTOM_FADE_DEFAULT) },
      },
      vertexShader: OFFSET_VERTEX,
      fragmentShader: OFFSET_FRAGMENT,
      depthTest: false,
      depthWrite: false,
    });
    this._quad = new FullScreenQuad(this._material);
    return this._quad;
  }

  /**
   * Copy an equirect into a new target with offset and zenith fade applied.
   * Caller owns and must dispose the returned target.
   * @param {THREE.WebGLRenderer} renderer
   * @param {THREE.Texture} source
   * @param {number} offsetEu
   * @param {{ top?: number, bottom?: number }} [fade]
   * @returns {THREE.WebGLRenderTarget|null}
   */
  bake(renderer, source, offsetEu = 0, fade = null) {
    if (!renderer || !source || typeof renderer.setRenderTarget !== 'function') return null;
    const shift = skyboxOffsetVShift(offsetEu);
    const top = normalizeSkyFade(fade?.top, SKY_TOP_FADE_DEFAULT);
    const bottom = normalizeSkyFade(fade?.bottom, SKY_BOTTOM_FADE_DEFAULT);
    const quad = this._ensureQuad();
    const target = createShiftedTarget(source);
    this._material.uniforms.tSource.value = source;
    this._material.uniforms.uShift.value = shift;
    this._material.uniforms.uFadeTop.value = top;
    this._material.uniforms.uSolidTop.value = skyFadeSolid(top);
    this._material.uniforms.uFadeBottom.value = bottom;
    this._material.uniforms.uSolidBottom.value = skyFadeSolid(bottom);

    const prevTarget = renderer.getRenderTarget();
    const prevTone = renderer.toneMapping;
    const prevOutput = renderer.outputColorSpace;
    const prevAutoClear = renderer.autoClear;
    try {
      renderer.toneMapping = THREE.NoToneMapping;
      renderer.outputColorSpace = source.colorSpace || THREE.LinearSRGBColorSpace;
      renderer.autoClear = true;
      renderer.setRenderTarget(target);
      quad.render(renderer);
    } finally {
      renderer.setRenderTarget(prevTarget);
      renderer.toneMapping = prevTone;
      renderer.outputColorSpace = prevOutput;
      renderer.autoClear = prevAutoClear;
      // Do not keep a sky image alive after it is replaced.
      this._material.uniforms.tSource.value = null;
    }
    return target;
  }

  dispose() {
    // FullScreenQuad.dispose() frees the shared quad geometry, so only the material is released.
    this._material?.dispose();
    this._material = null;
    this._quad = null;
  }
}

function createShiftedTarget(source) {
  const width = Math.max(2, source.image?.width || 1024);
  const height = Math.max(1, source.image?.height || 512);
  const hdr = source.type === THREE.HalfFloatType || source.type === THREE.FloatType;
  const target = new THREE.WebGLRenderTarget(width, height, {
    type: hdr ? THREE.HalfFloatType : THREE.UnsignedByteType,
    format: THREE.RGBAFormat,
    colorSpace: source.colorSpace || THREE.LinearSRGBColorSpace,
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    depthBuffer: false,
    stencilBuffer: false,
  });
  markOwnedGpuResource(target.texture);
  target.texture.mapping = THREE.EquirectangularReflectionMapping;
  target.texture.colorSpace = source.colorSpace || THREE.LinearSRGBColorSpace;
  target.texture.wrapS = THREE.RepeatWrapping;
  target.texture.wrapT = THREE.ClampToEdgeWrapping;
  return target;
}
