/**
 * Adult / Teenager / Child standing heights for Meshy + Tripo character import.
 * Engine-neutral meters; overrides come from editor settings.
 */

export const CHARACTER_HEIGHT_AGE_IDS = Object.freeze(['adult', 'teenager', 'child']);

export const DEFAULT_CHARACTER_HEIGHT_METERS = Object.freeze({
  adult: 1.75,
  teenager: 1.65,
  child: 1.3,
});

export const CHARACTER_HEIGHT_PRESETS = Object.freeze([
  Object.freeze({ id: 'adult', label: 'Adult' }),
  Object.freeze({ id: 'teenager', label: 'Teenager' }),
  Object.freeze({ id: 'child', label: 'Child' }),
]);

export const CHARACTER_HEIGHT_METERS_RANGE = Object.freeze({ min: 0.5, max: 2.5 });

const LAST_AGE_KEY = 'bb.characterHeightAge.v1';

export function normalizeCharacterHeightAgeId(value) {
  const id = String(value || '').trim().toLowerCase();
  return CHARACTER_HEIGHT_AGE_IDS.includes(id) ? id : 'adult';
}

export function clampCharacterHeightMeters(value, fallback = DEFAULT_CHARACTER_HEIGHT_METERS.adult) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  const clamped = Math.min(
    CHARACTER_HEIGHT_METERS_RANGE.max,
    Math.max(CHARACTER_HEIGHT_METERS_RANGE.min, n),
  );
  return Math.round(clamped * 1000) / 1000;
}

/**
 * @param {string} presetId
 * @param {{ adult?: number, teenager?: number, child?: number }|null|undefined} overrides
 */
export function getCharacterHeightMeters(presetId, overrides = null) {
  const id = normalizeCharacterHeightAgeId(presetId);
  const fromOverride = overrides?.[id];
  const fallback = DEFAULT_CHARACTER_HEIGHT_METERS[id];
  return clampCharacterHeightMeters(
    fromOverride != null ? fromOverride : fallback,
    fallback,
  );
}

export function loadLastCharacterHeightAge() {
  try {
    if (typeof localStorage === 'undefined') return 'adult';
    return normalizeCharacterHeightAgeId(localStorage.getItem(LAST_AGE_KEY));
  } catch {
    return 'adult';
  }
}

export function saveLastCharacterHeightAge(presetId) {
  const id = normalizeCharacterHeightAgeId(presetId);
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(LAST_AGE_KEY, id);
    }
  } catch {
    /* ignore quota / private mode */
  }
  return id;
}

/**
 * Read Adult/Teenager/Child meters from editor settings (or any plain object).
 * Safe when settings predate the Character heights fields.
 */
export function characterHeightOverridesFromSettings(settings) {
  const s = settings || {};
  return {
    adult: clampCharacterHeightMeters(
      s.characterHeightAdultMeters,
      DEFAULT_CHARACTER_HEIGHT_METERS.adult,
    ),
    teenager: clampCharacterHeightMeters(
      s.characterHeightTeenagerMeters,
      DEFAULT_CHARACTER_HEIGHT_METERS.teenager,
    ),
    child: clampCharacterHeightMeters(
      s.characterHeightChildMeters,
      DEFAULT_CHARACTER_HEIGHT_METERS.child,
    ),
  };
}
