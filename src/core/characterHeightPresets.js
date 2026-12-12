/**
 * Adult / Teenager / Child **eye** heights for Meshy + Tripo character import.
 * Measuring marks are eye lines; import normalize scales so eyes hit that line
 * (standing stature = eye / CHARACTER_EYE_TO_STATURE_RATIO). Engine-neutral meters.
 */

export const CHARACTER_HEIGHT_AGE_IDS = Object.freeze(['adult', 'teenager', 'child']);

/** Eye height ÷ standing height (Adult eye 1.60 m on 1.75 m stature). */
export const CHARACTER_EYE_TO_STATURE_RATIO = 1.6 / 1.75;

/** Default **eye** heights (meters). Adult matches Play / Metrics eye 1.6 m. */
export const DEFAULT_CHARACTER_HEIGHT_METERS = Object.freeze({
  adult: 1.6,
  teenager: 1.5,
  child: 1.2,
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
  if (!(Number.isFinite(n))) return fallback;
  const clamped = Math.min(
    CHARACTER_HEIGHT_METERS_RANGE.max,
    Math.max(CHARACTER_HEIGHT_METERS_RANGE.min, n),
  );
  return Math.round(clamped * 1000) / 1000;
}

/**
 * Eye height for an Age preset (measuring-bar line / Settings).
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

/** Alias — Settings / marks are eye heights. */
export function getCharacterEyeHeightMeters(presetId, overrides = null) {
  return getCharacterHeightMeters(presetId, overrides);
}

/** Standing stature from an eye-height setting (import / Meshy height_meters). */
export function statureFromEyeHeightMeters(eyeMeters, fallback = 1.75) {
  const eye = clampCharacterHeightMeters(eyeMeters, fallback * CHARACTER_EYE_TO_STATURE_RATIO);
  return clampCharacterHeightMeters(eye / CHARACTER_EYE_TO_STATURE_RATIO, fallback);
}

/** Eye height from a standing stature (legacy / API values). */
export function eyeHeightFromStatureMeters(statureMeters, fallback = DEFAULT_CHARACTER_HEIGHT_METERS.adult) {
  const stature = clampCharacterHeightMeters(statureMeters, fallback / CHARACTER_EYE_TO_STATURE_RATIO);
  return clampCharacterHeightMeters(stature * CHARACTER_EYE_TO_STATURE_RATIO, fallback);
}

/**
 * Standing height for import normalize / Meshy Auto-rig from an Age preset.
 */
export function getCharacterStatureMeters(presetId, overrides = null) {
  return statureFromEyeHeightMeters(getCharacterHeightMeters(presetId, overrides));
}

/**
 * Standing stature for Age using Edit → Settings → Character heights when present.
 * Keeps Height (m) in sync with Measuring rig eye marks (same overrides).
 * @param {string} presetId
 * @param {object|null|undefined} [settings] editor settings or plain overrides bag
 */
export function getCharacterStatureMetersFromSettings(presetId, settings = null) {
  if (!settings) return getCharacterStatureMeters(presetId);
  if (settings.adult != null || settings.teenager != null || settings.child != null) {
    return getCharacterStatureMeters(presetId, settings);
  }
  return getCharacterStatureMeters(presetId, characterHeightOverridesFromSettings(settings));
}

/**
 * Standing height the preview, Auto-rig and Import all use. A hand-typed Height
 * wins; otherwise it follows Age + current Settings eyes, so a Settings change
 * can never leave a stale stored height behind.
 * @param {{ userSet?: boolean, userMeters?: number|null, ageId: string, settings?: object|null }} args
 */
export function resolveCharacterStatureMeters({
  userSet = false,
  userMeters = null,
  ageId,
  settings = null,
}) {
  const n = Number(userMeters);
  if (userSet && Number.isFinite(n) && n > 0) return n;
  return getCharacterStatureMetersFromSettings(ageId, settings);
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
 * Read Adult/Teenager/Child **eye** meters from editor settings (or any plain object).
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
