import { Uniform } from 'three';
import { BlendFunction, Effect } from 'postprocessing';

const FRAGMENT = /* glsl */ `
uniform float exposure;

void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
  outputColor = vec4(inputColor.rgb * exposure, inputColor.a);
}
`;

/**
 * Scales linear HDR colour by an exposure factor, placed immediately before the tone mapper.
 *
 * Three's own tone mapping applies `renderer.toneMappingExposure` inside its shader, but the
 * composer turns renderer tone mapping off (the HDR buffers must stay linear) and the pmndrs
 * ToneMappingEffect has no exposure input. Without this, exposure silently did nothing whenever
 * the composer was running.
 */
export class ExposureEffect extends Effect {
  /** @param {number} [exposure] */
  constructor(exposure = 1) {
    super('ExposureEffect', FRAGMENT, {
      blendFunction: BlendFunction.SET,
      uniforms: new Map([['exposure', new Uniform(exposure)]]),
    });
  }

  get exposure() {
    return this.uniforms.get('exposure').value;
  }

  set exposure(value) {
    this.uniforms.get('exposure').value = value;
  }
}
