/**
 * SSR shaders: Three's SSRShader / SSRBlurShader with the fixes that stop reflections
 * turning materials into a sparkly mess.
 *
 * Three's stock shaders are patched by string replacement (their source is not ours), and
 * `patchSsrShaderSource` throws if a target string is missing so a Three upgrade fails
 * loudly (covered by a test) instead of silently losing a fix.
 *
 * Fixes:
 *  - per-pixel reflectivity: the mask texture holds a 0..1 strength (from roughness)
 *    and scales the reflection, instead of the stock 0/1 per-mesh switch;
 *  - radiance clamp: HDR samples (lights, emissives) are limited by luminance so a bright
 *    pixel cannot become a firefly after the blur;
 *  - screen-edge fade: a ray that lands near the screen border fades out, so there is no
 *    hard cut where the reflected object leaves the frame;
 *  - blur NaN guard: the stock blur divides by the summed alpha, which is 0 outside any
 *    reflection, producing NaN pixels that blend as black / white speckle.
 */
import { SSRBlurShader, SSRShader } from 'three/addons/shaders/SSRShader.js';

/** Default luminance cap for a reflected sample (scene-linear). */
export const SSR_MAX_RADIANCE = 3;
/** Fraction of the screen (0..0.5) over which a reflection fades near the border. */
export const SSR_EDGE_FADE = 0.08;

function replaceOnce(source, from, to) {
  if (!source.includes(from)) {
    throw new Error(`SSR shader patch target not found: ${from.slice(0, 60)}`);
  }
  return source.replace(from, to);
}

/**
 * @param {string} fragment stock SSRShader fragment source
 * @returns {string}
 */
export function patchSsrFragment(fragment) {
  let src = fragment;
  src = replaceOnce(
    src,
    'uniform float thickness;',
    'uniform float thickness;\n\t\tuniform float maxRadiance;\n\t\tuniform float edgeFade;',
  );
  // Reflectivity mask read for every pixel (the stock code only reads it in SELECTIVE mode
  // and only uses it as an on / off test).
  src = replaceOnce(
    src,
    'float depth = getDepth( vUv );',
    'float reflectMask = 1.;\n\t\t\t#ifdef SELECTIVE\n\t\t\t\treflectMask = texture2D(tMetalness,vUv).r;\n\t\t\t#endif\n\t\t\tfloat depth = getDepth( vUv );',
  );
  src = replaceOnce(src, 'float op=opacity;', 'float op=opacity*reflectMask;');
  src = replaceOnce(
    src,
    'gl_FragColor.xyz=reflectColor.xyz;',
    [
      'vec3 rc=reflectColor.xyz;',
      '\t\t\t\t\t\tfloat rcLum=dot(rc,vec3(0.2126,0.7152,0.0722));',
      '\t\t\t\t\t\trc*=min(1.,maxRadiance/max(rcLum,1e-4));',
      '\t\t\t\t\t\tvec2 edgeD=min(uv,1.-uv);',
      '\t\t\t\t\t\top*=smoothstep(0.,max(edgeFade,1e-4),min(edgeD.x,edgeD.y));',
      '\t\t\t\t\t\tgl_FragColor.xyz=rc;',
    ].join('\n'),
  );
  return src;
}

/**
 * @param {string} fragment stock SSRBlurShader fragment source
 * @returns {string}
 */
export function patchSsrBlurFragment(fragment) {
  return replaceOnce(fragment, '+ct.rgb*ct.a*coeSide)/a;', '+ct.rgb*ct.a*coeSide)/max(a,1e-4);');
}

export const SSR_SHADER = {
  ...SSRShader,
  uniforms: {
    ...SSRShader.uniforms,
    maxRadiance: { value: SSR_MAX_RADIANCE },
    edgeFade: { value: SSR_EDGE_FADE },
  },
  fragmentShader: patchSsrFragment(SSRShader.fragmentShader),
};

export const SSR_BLUR_SHADER = {
  ...SSRBlurShader,
  fragmentShader: patchSsrBlurFragment(SSRBlurShader.fragmentShader),
};
