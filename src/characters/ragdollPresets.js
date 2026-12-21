/**
 * Built-in + user ragdoll preset helpers (engine-neutral).
 * Presets store tuning only — Enable is preview-session state, not saved.
 */

import {
  DEFAULT_CHARACTER_RAGDOLL,
  normalizeCharacterRagdoll,
} from './characterSchema.js';

export const RAGDOLL_PRESET_SCHEMA_VERSION = 1;

/** Settings blob without `enabled`. */
export function ragdollSettingsFromSource(raw) {
  const full = normalizeCharacterRagdoll(raw);
  const { enabled: _enabled, ...settings } = full;
  return settings;
}

export function createEmptyRagdollPresetIndex() {
  return {
    schemaVersion: RAGDOLL_PRESET_SCHEMA_VERSION,
    presets: [],
  };
}

/**
 * @param {object} raw
 * @returns {{ schemaVersion: number, id: string, name: string, settings: object, createdAt: number, updatedAt: number }|null}
 */
export function normalizeRagdollPreset(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const id = String(raw.id || '').trim();
  if (!id || id.includes('..') || id.includes('/') || id.includes('\\')) return null;
  const name = String(raw.name || id).trim() || id;
  return {
    schemaVersion: RAGDOLL_PRESET_SCHEMA_VERSION,
    id,
    name,
    settings: ragdollSettingsFromSource(raw.settings ?? raw),
    createdAt: Number(raw.createdAt) || Date.now(),
    updatedAt: Number(raw.updatedAt) || Date.now(),
  };
}

export function normalizeRagdollPresetIndex(raw) {
  const empty = createEmptyRagdollPresetIndex();
  if (!raw || typeof raw !== 'object') return empty;
  const list = Array.isArray(raw.presets)
    ? raw.presets.map(normalizeRagdollPreset).filter(Boolean)
    : [];
  return {
    schemaVersion: RAGDOLL_PRESET_SCHEMA_VERSION,
    presets: list,
  };
}

export function createRagdollPresetDoc({ id, name, settings = null } = {}) {
  const now = Date.now();
  return normalizeRagdollPreset({
    id,
    name,
    settings: settings ?? DEFAULT_CHARACTER_RAGDOLL,
    createdAt: now,
    updatedAt: now,
  });
}

/** Apply preset tuning onto current ragdoll (Enable is preview-session only). */
export function applyRagdollPresetToCharacter(_currentRagdoll, presetSettings) {
  return normalizeCharacterRagdoll(ragdollSettingsFromSource(presetSettings));
}

/**
 * Built-in starters (id prefix `builtin:` — not stored on disk).
 * Non-default builtins keep the pre-2026-12-21 numbers they were tuned with,
 * so a Default change does not rewrite Heavy / Light / Stiff / Knockback.
 * @type {{ id: string, name: string, builtin: true, settings: object }[]}
 */
const PINNED_BUILTIN_BASE = Object.freeze({
  gravityScale: 1,
  simulationSpeed: 1,
  radiusScale: 1,
  densityScale: 1.05,
  linearDamping: 0.5,
  angularDamping: 1.55,
  floorFriction: 1.05,
  bodyFriction: 0.95,
  restitution: 0,
  impulseStrength: 0.12,
  torqueStrength: 0.0015,
  impulseUpBias: 0.12,
  impulseAim: 'random',
  impulseTarget: 'hips',
  settleStillSeconds: 1,
  includeArms: true,
  includeHead: true,
  includeHands: true,
  includeFeet: true,
  selfCollision: true,
  jointLimits: true,
  bodyPresets: Object.freeze({
    height: 'adult',
    build: 'average',
    weight: 'average',
  }),
  jointOverrides: Object.freeze({}),
});

export const BUILTIN_RAGDOLL_PRESETS = Object.freeze([
  {
    id: 'builtin:default',
    name: 'Default',
    builtin: true,
    settings: ragdollSettingsFromSource(DEFAULT_CHARACTER_RAGDOLL),
  },
  {
    id: 'builtin:heavy',
    name: 'Heavy / thud',
    builtin: true,
    settings: ragdollSettingsFromSource({
      ...PINNED_BUILTIN_BASE,
      gravityScale: 1.85,
      impulseStrength: 0.04,
      torqueStrength: 0.003,
      impulseUpBias: 0.1,
      impulseAim: 'random',
      impulseTarget: 'hips',
      densityScale: 2.6,
      radiusScale: 1.15,
      linearDamping: 1.0,
      angularDamping: 2.15,
      floorFriction: 1.4,
      bodyFriction: 1.2,
      restitution: 0,
      jointLimits: true,
    }),
  },
  {
    id: 'builtin:light',
    name: 'Light / floaty',
    builtin: true,
    settings: ragdollSettingsFromSource({
      ...PINNED_BUILTIN_BASE,
      gravityScale: 0.65,
      impulseStrength: 0.1,
      torqueStrength: 0.002,
      impulseUpBias: 0.35,
      impulseAim: 'forward',
      impulseTarget: 'chest',
      densityScale: 0.7,
      radiusScale: 0.9,
      linearDamping: 0.4,
      // Still floaty, but enough spin drag that arms stay out of the face.
      angularDamping: 1.45,
      floorFriction: 0.85,
      bodyFriction: 0.75,
      restitution: 0,
      jointLimits: true,
    }),
  },
  {
    id: 'builtin:stiff',
    name: 'Stiff corpse',
    builtin: true,
    settings: ragdollSettingsFromSource({
      ...PINNED_BUILTIN_BASE,
      gravityScale: 1.1,
      impulseStrength: 0.04,
      torqueStrength: 0.001,
      impulseUpBias: 0.1,
      impulseAim: 'random',
      impulseTarget: 'hips',
      densityScale: 1.45,
      radiusScale: 1,
      linearDamping: 1.2,
      angularDamping: 2.75,
      floorFriction: 1.2,
      bodyFriction: 1.1,
      includeArms: true,
      includeHead: true,
      includeHands: true,
      includeFeet: true,
      jointLimits: true,
    }),
  },
  {
    id: 'builtin:knockback',
    name: 'Dramatic knockback',
    builtin: true,
    settings: ragdollSettingsFromSource({
      ...PINNED_BUILTIN_BASE,
      gravityScale: 1,
      // Readable shove without turning limbs into a propeller.
      impulseStrength: 0.16,
      torqueStrength: 0.0025,
      impulseUpBias: 0.2,
      impulseAim: 'forward',
      impulseTarget: 'chest',
      densityScale: 1,
      linearDamping: 0.5,
      angularDamping: 1.75,
      floorFriction: 0.95,
      restitution: 0,
      jointLimits: true,
    }),
  },
]);

export function listMergedRagdollPresets(userPresets = []) {
  const users = (userPresets || [])
    .map(normalizeRagdollPreset)
    .filter(Boolean)
    .map((p) => ({ ...p, builtin: false }));
  return [...BUILTIN_RAGDOLL_PRESETS, ...users];
}

export function findRagdollPreset(mergedList, id) {
  const safe = String(id || '').trim();
  if (!safe) return null;
  return (mergedList || []).find((p) => p.id === safe) || null;
}
