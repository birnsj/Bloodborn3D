/**
 * Pole fade for the inner cloud sphere.
 *
 * An equirectangular cloud map pinches where the sphere UVs meet at the top and
 * bottom. Fading the layer alpha at those poles hides the stretched clouds and
 * leaves the sky image behind them.
 */

/** UV distance from each pole that fades from clear to full cloud opacity. */
export const SKY_CLOUD_POLE_FADE = 0.28;

/**
 * Fragment chunk inserted after the cloud map sample. The smoothstep is squared so
 * the stretched pole stays clear longer.
 */
export function skyCloudPoleFadeGlsl() {
  return [
    '#ifdef USE_MAP',
    `  float skyCloudFade = smoothstep(0.0, ${SKY_CLOUD_POLE_FADE.toFixed(6)}, min(vMapUv.y, 1.0 - vMapUv.y));`,
    '  diffuseColor.a *= skyCloudFade * skyCloudFade;',
    '#endif',
  ].join('\n');
}
