/**
 * Level sky Offset math. A zero Sky offset keeps the panorama Sky Works draws.
 * A non-zero Sky offset shifts that panorama in V so the horizon stays level.
 * Object offset stays a world-Y move for sky-scene objects and the cloud sphere.
 * Runtime only: no React, no editor imports.
 */

import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { SKYBOX_OFFSET_EU_PER_V, SKYBOX_OFFSET_V_LIMIT } from '../core/skyOffset.js';
import { markOwnedGpuResource } from './gpuResources.js';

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
varying vec2 vUv;
void main() {
  // Positive shift samples higher in the panorama, so sky content drops into the view
  // and the horizon stays level.
  float v = clamp(vUv.y + uShift, 0.0, 1.0);
  gl_FragColor = texture2D(tSource, vec2(vUv.x, v));
}
`;

/** Copies an equirect with the Sky-offset V shift. One material and quad serve every bake. */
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
   * Copy an equirect into a new target with the offset applied.
   * Caller owns and must dispose the returned target.
   * @param {THREE.WebGLRenderer} renderer
   * @param {THREE.Texture} source
   * @param {number} offsetEu
   * @returns {THREE.WebGLRenderTarget|null}
   */
  bake(renderer, source, offsetEu) {
    const shift = skyboxOffsetVShift(offsetEu);
    if (!renderer || !source || shift === 0) return null;
    const quad = this._ensureQuad();
    const target = createShiftedTarget(source);
    this._material.uniforms.tSource.value = source;
    this._material.uniforms.uShift.value = shift;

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

