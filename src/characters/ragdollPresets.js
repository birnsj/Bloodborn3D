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
 * @type {{ id: string, name: string, builtin: true, settings: object }[]}
 */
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
      ...DEFAULT_CHARACTER_RAGDOLL,
      gravityScale: 1.85,
      impulseStrength: 0.04,
      torqueStrength: 0.005,
      impulseUpBias: 0.1,
      impulseAim: 'random',
      impulseTarget: 'hips',
      densityScale: 2.6,
      radiusScale: 1.15,
      linearDamping: 0.9,
      angularDamping: 1.8,
      floorFriction: 1.4,
      bodyFriction: 1.2,
      restitution: 0,
    }),
  },
  {
    id: 'builtin:light',
    name: 'Light / floaty',
    builtin: true,
    settings: ragdollSettingsFromSource({
      ...DEFAULT_CHARACTER_RAGDOLL,
      gravityScale: 0.35,
      impulseStrength: 0.28,
      torqueStrength: 0.015,
      impulseUpBias: 1.0,
      impulseAim: 'forward',
      impulseTarget: 'chest',
      densityScale: 0.35,
      radiusScale: 0.75,
      linearDamping: 0.1,
      angularDamping: 0.25,
      floorFriction: 0.45,
      bodyFriction: 0.4,
      restitution: 0.12,
    }),
  },
  {
    id: 'builtin:stiff',
    name: 'Stiff corpse',
    builtin: true,
    settings: ragdollSettingsFromSource({
      ...DEFAULT_CHARACTER_RAGDOLL,
      gravityScale: 1.1,
      impulseStrength: 0.06,
      torqueStrength: 0.002,
      impulseUpBias: 0.15,
      impulseAim: 'random',
      impulseTarget: 'hips',
      densityScale: 1.5,
      radiusScale: 1,
      linearDamping: 1.2,
      angularDamping: 2.8,
      floorFriction: 1.2,
      bodyFriction: 1.1,
      includeArms: true,
      includeHead: true,
      includeHands: false,
      includeFeet: true,
    }),
  },
  {
    id: 'builtin:knockback',
    name: 'Dramatic knockback',
    builtin: true,
    settings: ragdollSettingsFromSource({
      ...DEFAULT_CHARACTER_RAGDOLL,
      gravityScale: 1,
      // Keep shove readable but below the stretch threshold for impulse joints.
      impulseStrength: 0.35,
      torqueStrength: 0.012,
      impulseUpBias: 0.35,
      impulseAim: 'forward',
      impulseTarget: 'chest',
      densityScale: 0.95,
      linearDamping: 0.25,
      angularDamping: 0.5,
      floorFriction: 0.85,
      restitution: 0.05,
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
