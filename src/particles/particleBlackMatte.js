/**
 * Unity Labs sheets shipped as opaque art on black. Normal or Multiply draws
 * that black as a square; Additive leaves it unlit.
 */
export const OPAQUE_BLACK_PARTICLE_SHEETS = Object.freeze([
  'tex_particle_unity_fire_ball_01',
  'tex_particle_unity_fire_ball_02',
  'tex_particle_unity_fire_ball_03',
  'tex_particle_unity_fire_ball_04',
  'tex_particle_unity_flame_02_temperature',
  'tex_particle_unity_flame_03_hollow',
  'tex_particle_unity_small_flame_01_smaller',
]);

const OPAQUE_BLACK = new Set(OPAQUE_BLACK_PARTICLE_SHEETS);

/** True when Random Generate must keep this sheet on additive. */
export function particleSheetNeedsAdditive(textureAssetId) {
  return OPAQUE_BLACK.has(String(textureAssetId || ''));
}
