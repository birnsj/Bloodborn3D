/**
 * Ranges for the two Skybox offsets (pure data, shared by the runtime, saves and World Settings).
 */

/** Editor units that move the sampled panorama by one full V. */
export const SKYBOX_OFFSET_EU_PER_V = 4000;
/** Keep a little of the poles so a large Sky offset cannot empty the sky. */
export const SKYBOX_OFFSET_V_LIMIT = 0.45;
/** Largest Sky offset, either way, that still moves the image. */
export const SKY_OFFSET_EFFECTIVE_LIMIT_EU = Math.round(SKYBOX_OFFSET_V_LIMIT * SKYBOX_OFFSET_EU_PER_V);
/** Largest Sky offset or Objects offset, either way, that a level file keeps. */
export const SKYBOX_OFFSET_SAVE_LIMIT_EU = 10000;
