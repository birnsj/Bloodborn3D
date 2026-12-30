/**
 * Engine-neutral Health block stored on a prefab.
 * This is configuration only. Play does not keep current health here.
 */

export const HEALTH_FIELD_KEYS = Object.freeze([
  'maximumHealth',
  'startingHealth',
  'invulnerable',
  'regenerationEnabled',
  'regenerationRate',
  'regenerationDelay',
]);

function finiteNumber(raw, fallback) {
  const n = Number(raw);
  return Number.isFinite(n) ? n : fallback;
}

function nonNegative(raw, fallback) {
  return Math.max(0, finiteNumber(raw, fallback));
}

/** Designer defaults: 100 / 100, not invulnerable, no regeneration. */
export function createDefaultHealthBlock(partial = {}) {
  return normalizeHealthBlock({
    maximumHealth: 100,
    startingHealth: 100,
    invulnerable: false,
    regenerationEnabled: false,
    regenerationRate: 1,
    regenerationDelay: 5,
    ...partial,
  });
}

/**
 * @param {unknown} raw
 * @returns {object|null} null when the prefab has no Health block
 */
export function normalizeHealthBlock(raw) {
  if (raw == null) return null;
  if (typeof raw !== 'object' || Array.isArray(raw)) return null;
  const maximumHealth = nonNegative(raw.maximumHealth, 100);
  const startingHealth = Math.min(maximumHealth, nonNegative(raw.startingHealth, 100));
  return {
    maximumHealth,
    startingHealth,
    invulnerable: raw.invulnerable === true,
    regenerationEnabled: raw.regenerationEnabled === true,
    regenerationRate: nonNegative(raw.regenerationRate, 1),
    regenerationDelay: nonNegative(raw.regenerationDelay, 5),
  };
}
