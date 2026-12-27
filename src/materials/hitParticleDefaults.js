/**
 * Default Play hit particles. Engine Content ids, so a packaged game can ship them
 * without any project material naming them.
 */

export const HIT_PARTICLE_NONE = 'none';

export const DEFAULT_HIT_PARTICLE_ASSET_IDS = Object.freeze([
  'fx_hit_spark_burst',
  'fx_hit_dust_puff',
  'fx_hit_debris_chips',
]);

/** Default NPC hit burst. Engine Content, so a packaged game can ship it. */
export const DEFAULT_NPC_HIT_PARTICLE_ASSET_IDS = Object.freeze([
  'fx_hit_blood_spray',
]);

/** Engine Content material whose Hit particle is Blood Spray. */
export const DEFAULT_ENEMY_MATERIAL_ID = 'mat_enemy_flesh';

export function isHitParticleNone(id) {
  return id === HIT_PARTICLE_NONE;
}

export function normalizeHitParticleAssetId(raw) {
  if (raw == null || raw === '') return null;
  const id = String(raw).trim();
  return id || null;
}

/**
 * Surface particle owns the burst.
 * Empty uses Spark Burst, Dust Puff, and Debris Chips together.
 * `none` leaves the hit without particles.
 * @param {object|null} surfaceDef
 * @returns {string[]}
 */
export function resolveHitParticleAssetIds(surfaceDef) {
  const id = normalizeHitParticleAssetId(surfaceDef?.hitParticleAssetId) || '';
  if (isHitParticleNone(id)) return [];
  if (id) return [id];
  return [...DEFAULT_HIT_PARTICLE_ASSET_IDS];
}

/**
 * Enemy material owns the burst.
 * Empty uses Blood Spray. `none` leaves the hit without particles.
 * @param {object|null} surfaceDef
 * @returns {string[]}
 */
export function resolveNpcHitParticleAssetIds(surfaceDef) {
  const id = normalizeHitParticleAssetId(surfaceDef?.hitParticleAssetId) || '';
  if (isHitParticleNone(id)) return [];
  if (id) return [id];
  return [...DEFAULT_NPC_HIT_PARTICLE_ASSET_IDS];
}
