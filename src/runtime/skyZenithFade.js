/**
 * Pole fade for image panoramas.
 *
 * Equirect skies pinch at the zenith and nadir: those scanlines stretch into a
 * disc with radial streaks. Fading each cap toward the sky colour just inside it
 * hides the pinch. The fade is a display bake; lighting stays on the unfaded map.
 * Size comes from the level Top fade and Bottom fade.
 */

export {
  SKY_BOTTOM_FADE_DEFAULT,
  SKY_FADE_MAX,
  SKY_FADE_SOLID_FRACTION,
  SKY_TOP_FADE_DEFAULT,
  normalizeSkyFade,
  skyFadeSolid,
} from '../core/skyZenithFade.js';

/** Ring samples used to pick each fade colour. Whole number, cheap on one bake. */
export const SKY_ZENITH_FADE_SAMPLES = 16;
