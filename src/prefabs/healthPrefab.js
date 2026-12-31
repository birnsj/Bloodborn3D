/**
 * Engine-neutral Health block stored on a prefab.
 * This is configuration only. Play does not keep current health here.
 */

export const HEALTH_FIELD_KEYS = Object.freeze([
  'enabled',
  'health',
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

function authoredHealth(raw) {
  if (raw.maximumHealth != null && raw.maximumHealth !== '') {
    return nonNegative(raw.maximumHealth, 0);
  }
  if (raw.health != null && raw.health !== '') {
    return nonNegative(raw.health, 0);
  }
  if (raw.startingHealth != null && raw.startingHealth !== '') {
    return nonNegative(raw.startingHealth, 0);
  }
  return 0;
}

function sameHealthBlock(a, b) {
  return HEALTH_FIELD_KEYS.every((key) => a[key] === b[key]);
}

/** Unused disabled Health: off, Health 0, and the preserved flag defaults. */
export function createDisabledHealthBlock() {
  return {
    enabled: false,
    health: 0,
    invulnerable: false,
    regenerationEnabled: false,
    regenerationRate: 1,
    regenerationDelay: 5,
  };
}

/** New enabled Health. The Health field defaults to 0. */
export function createDefaultHealthBlock(partial = {}) {
  return normalizeHealthBlock({
    enabled: true,
    health: 0,
    invulnerable: false,
    regenerationEnabled: false,
    regenerationRate: 1,
    regenerationDelay: 5,
    ...partial,
  });
}

/**
 * Old Maximum / Starting Health becomes one Health value from Maximum Health.
 * A block with neither old field keeps an explicit `health` number.
 * @param {unknown} raw
 * @returns {object|null} null when the prefab has no Health block
 */
export function normalizeHealthBlock(raw) {
  if (raw == null) return null;
  if (typeof raw !== 'object' || Array.isArray(raw)) return null;
  const legacy = raw.maximumHealth != null || raw.startingHealth != null;
  return {
    enabled: raw.enabled === false ? false : (raw.enabled === true || legacy || raw.enabled == null),
    health: authoredHealth(raw),
    invulnerable: raw.invulnerable === true,
    regenerationEnabled: raw.regenerationEnabled === true,
    regenerationRate: nonNegative(raw.regenerationRate, 1),
    regenerationDelay: nonNegative(raw.regenerationDelay, 5),
  };
}

/** Editor draft for a prefab whose saved Health is missing or disabled. */
export function editorHealthDraft(health) {
  return normalizeHealthBlock(health) || createDisabledHealthBlock();
}

/**
 * Disk payload. Unused disabled defaults stay omitted so a plain prefab
 * does not gain a Health block. Disabled Health with retained values is kept.
 */
export function persistedHealthBlock(health) {
  const block = normalizeHealthBlock(health);
  if (!block) return null;
  if (!block.enabled && sameHealthBlock(block, createDisabledHealthBlock())) return null;
  return block;
}

/**
 * Child overrides: Maximum Health becomes Health. A Starting Health override
 * is dropped because migration uses Maximum Health.
 */
export function migrateHealthOverrides(overrides) {
  if (!overrides || typeof overrides !== 'object' || Array.isArray(overrides)) return overrides;
  const next = { ...overrides };
  if (Object.prototype.hasOwnProperty.call(next, 'health.maximumHealth')) {
    if (!Object.prototype.hasOwnProperty.call(next, 'health.health')) {
      next['health.health'] = next['health.maximumHealth'];
    }
    delete next['health.maximumHealth'];
  }
  delete next['health.startingHealth'];
  return next;
}
