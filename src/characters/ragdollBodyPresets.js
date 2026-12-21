/**
 * Quick Height / Build / Weight dropdowns for the Ragdoll Editor.
 * Pure data → stature + limp scale patches (engine-neutral).
 */

import { statureFromEyeHeightMeters } from '../core/characterHeightPresets.js';

/** Match DEFAULT_CHARACTER_RAGDOLL averages (avoid importing characterSchema — cycle). */
const AVG = Object.freeze({
  radiusScale: 1,
  densityScale: 1.05,
  gravityScale: 1,
  linearDamping: 0.45,
  angularDamping: 1.55,
});

export const RAGDOLL_HEIGHT_IDS = Object.freeze([
  'child', 'teen', 'adultShort', 'adult', 'adultTall',
]);

export const RAGDOLL_BUILD_IDS = Object.freeze([
  'slim', 'average', 'stocky', 'bulky',
]);

export const RAGDOLL_WEIGHT_IDS = Object.freeze([
  'light', 'average', 'heavy', 'massive',
]);

export const RAGDOLL_HEIGHT_OPTIONS = Object.freeze([
  Object.freeze({ id: 'child', label: 'Child' }),
  Object.freeze({ id: 'teen', label: 'Teen' }),
  Object.freeze({ id: 'adultShort', label: 'Adult short' }),
  Object.freeze({ id: 'adult', label: 'Adult' }),
  Object.freeze({ id: 'adultTall', label: 'Adult tall' }),
]);

export const RAGDOLL_BUILD_OPTIONS = Object.freeze([
  Object.freeze({ id: 'slim', label: 'Slim' }),
  Object.freeze({ id: 'average', label: 'Average' }),
  Object.freeze({ id: 'stocky', label: 'Stocky' }),
  Object.freeze({ id: 'bulky', label: 'Bulky' }),
]);

export const RAGDOLL_WEIGHT_OPTIONS = Object.freeze([
  Object.freeze({ id: 'light', label: 'Light' }),
  Object.freeze({ id: 'average', label: 'Average' }),
  Object.freeze({ id: 'heavy', label: 'Heavy' }),
  Object.freeze({ id: 'massive', label: 'Massive' }),
]);

export const DEFAULT_RAGDOLL_BODY_PRESETS = Object.freeze({
  height: 'adult',
  build: 'average',
  weight: 'average',
});

/** Standing stature (m) for Height dropdown. */
const HEIGHT_STATURE_M = Object.freeze({
  child: statureFromEyeHeightMeters(1.2),
  teen: statureFromEyeHeightMeters(1.5),
  adultShort: 1.65,
  adult: 1.75,
  adultTall: 1.9,
});

const BUILD_PATCH = Object.freeze({
  slim: { radiusScale: 0.82, angularDamping: 1.35 },
  average: { radiusScale: AVG.radiusScale, angularDamping: AVG.angularDamping },
  stocky: { radiusScale: 1.18, angularDamping: 1.75 },
  bulky: { radiusScale: 1.35, angularDamping: 2.0, linearDamping: 0.65 },
});

const WEIGHT_PATCH = Object.freeze({
  light: { densityScale: 0.7, gravityScale: 0.92 },
  average: {
    densityScale: AVG.densityScale,
    gravityScale: AVG.gravityScale,
  },
  heavy: { densityScale: 1.85, gravityScale: 1.35 },
  massive: { densityScale: 2.7, gravityScale: 1.75, linearDamping: 0.85 },
});

export function normalizeRagdollHeightId(value) {
  const id = String(value || '').trim();
  return RAGDOLL_HEIGHT_IDS.includes(id) ? id : DEFAULT_RAGDOLL_BODY_PRESETS.height;
}

export function normalizeRagdollBuildId(value) {
  const id = String(value || '').trim();
  return RAGDOLL_BUILD_IDS.includes(id) ? id : DEFAULT_RAGDOLL_BODY_PRESETS.build;
}

export function normalizeRagdollWeightId(value) {
  const id = String(value || '').trim();
  return RAGDOLL_WEIGHT_IDS.includes(id) ? id : DEFAULT_RAGDOLL_BODY_PRESETS.weight;
}

/**
 * @param {object|null|undefined} raw
 * @returns {{ height: string, build: string, weight: string }}
 */
export function normalizeRagdollBodyPresets(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  return {
    height: normalizeRagdollHeightId(src.height),
    build: normalizeRagdollBuildId(src.build),
    weight: normalizeRagdollWeightId(src.weight),
  };
}

/**
 * Numeric patch from the three dropdowns.
 * @param {{ height?: string, build?: string, weight?: string }|null|undefined} presets
 * @returns {{
 *   heightMeters: number,
 *   radiusScale: number,
 *   densityScale: number,
 *   gravityScale: number,
 *   linearDamping: number,
 *   angularDamping: number,
 * }}
 */
export function ragdollBodyPresetPatch(presets) {
  const p = normalizeRagdollBodyPresets(presets);
  const build = BUILD_PATCH[p.build] || BUILD_PATCH.average;
  const weight = WEIGHT_PATCH[p.weight] || WEIGHT_PATCH.average;
  return {
    heightMeters: HEIGHT_STATURE_M[p.height] ?? HEIGHT_STATURE_M.adult,
    radiusScale: build.radiusScale ?? AVG.radiusScale,
    densityScale: weight.densityScale ?? AVG.densityScale,
    gravityScale: weight.gravityScale ?? AVG.gravityScale,
    linearDamping: weight.linearDamping ?? build.linearDamping ?? AVG.linearDamping,
    angularDamping: build.angularDamping ?? AVG.angularDamping,
  };
}

/**
 * Apply dropdowns onto current ragdoll + return heightMeters for the character doc.
 * Does not clear jointOverrides.
 * @param {object} currentRagdoll
 * @param {{ height?: string, build?: string, weight?: string }} nextPresets
 */
export function applyRagdollBodyPresets(currentRagdoll, nextPresets) {
  const bodyPresets = normalizeRagdollBodyPresets({
    ...(currentRagdoll?.bodyPresets || {}),
    ...nextPresets,
  });
  const patch = ragdollBodyPresetPatch(bodyPresets);
  return {
    ragdollPartial: {
      bodyPresets,
      radiusScale: patch.radiusScale,
      densityScale: patch.densityScale,
      gravityScale: patch.gravityScale,
      linearDamping: patch.linearDamping,
      angularDamping: patch.angularDamping,
    },
    heightMeters: patch.heightMeters,
  };
}

export function ragdollBodyPresetSummary(presets) {
  const p = normalizeRagdollBodyPresets(presets);
  const h = RAGDOLL_HEIGHT_OPTIONS.find((o) => o.id === p.height)?.label || p.height;
  const b = RAGDOLL_BUILD_OPTIONS.find((o) => o.id === p.build)?.label || p.build;
  const w = RAGDOLL_WEIGHT_OPTIONS.find((o) => o.id === p.weight)?.label || p.weight;
  return `${h} · ${b} · ${w}`;
}
