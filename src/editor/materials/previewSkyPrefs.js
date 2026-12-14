/**
 * Shared Sky Box choice for Characters, Animation, Meshy, Material Editor,
 * and Particle Editor previews.
 * `sky` is the last real Sky Box picked. `skyOn` is the Characters/Animation
 * bar checkbox (Material / Particle use the Sky Box dropdown: None clears
 * `skyOn` without forgetting `sky`). The module store survives leaving those
 * editors and coming back in the same session; localStorage keeps the same
 * values across a reload.
 */
import { DEFAULT_PREVIEW_SKY, isPreviewSkyNone } from './previewDisplayOptions.js';

const STORAGE_KEY = 'bloodbound.editor.previewSky.v3';
const LEGACY_STORAGE_KEYS = [
  'bloodbound.editor.previewSky.v1',
  'bloodbound.editor.previewSky.v2',
];
const LISTENERS = new Set();

function clampRotation(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return 0;
  const wrapped = ((n % 360) + 360) % 360;
  return wrapped;
}

function rememberedSky(value, fallback = DEFAULT_PREVIEW_SKY) {
  const trimmed = typeof value === 'string' ? value.trim() : '';
  if (!trimmed || isPreviewSkyNone(trimmed)) {
    return isPreviewSkyNone(fallback) ? DEFAULT_PREVIEW_SKY : fallback;
  }
  return trimmed;
}

function fromStored(raw = {}) {
  const sky = rememberedSky(raw.sky);
  return {
    sky,
    skyOn: Boolean(raw.skyOn) && !isPreviewSkyNone(sky),
    skyRotation: clampRotation(raw.skyRotation),
  };
}

function applyPartial(prev, partial = {}) {
  const hasSky = Object.prototype.hasOwnProperty.call(partial, 'sky');
  const incoming = hasSky && typeof partial.sky === 'string' ? partial.sky.trim() : '';
  const pickingSky = hasSky && incoming && !isPreviewSkyNone(incoming);
  const pickingNone = hasSky && !pickingSky;
  const sky = pickingSky ? incoming : prev.sky;
  let skyOn = prev.skyOn;
  if (Object.prototype.hasOwnProperty.call(partial, 'skyOn')) skyOn = Boolean(partial.skyOn);
  else if (pickingNone) skyOn = false;
  else if (pickingSky) skyOn = true;
  if (isPreviewSkyNone(sky)) skyOn = false;
  return {
    sky: isPreviewSkyNone(sky) ? DEFAULT_PREVIEW_SKY : sky,
    skyOn,
    skyRotation: Object.prototype.hasOwnProperty.call(partial, 'skyRotation')
      ? clampRotation(partial.skyRotation)
      : prev.skyRotation,
  };
}

/** Sky id the preview should draw. Off or no pick is None. */
export function appliedPreviewSky(prefs = {}) {
  if (!prefs.skyOn || isPreviewSkyNone(prefs.sky)) return DEFAULT_PREVIEW_SKY;
  return prefs.sky;
}

function clearLegacyKeys() {
  try {
    for (const key of LEGACY_STORAGE_KEYS) localStorage.removeItem(key);
  } catch {
    /* ignore */
  }
}

function readStored() {
  try {
    clearLegacyKeys();
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return fromStored();
    return fromStored(JSON.parse(raw));
  } catch {
    return fromStored();
  }
}

function writeStored(next) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    /* ignore quota / private mode */
  }
}

/** @type {{ sky: string, skyOn: boolean, skyRotation: number }} */
let state = readStored();

function emit() {
  for (const listener of LISTENERS) {
    try { listener(state); } catch { /* ignore */ }
  }
}

function same(a, b) {
  return a.sky === b.sky && a.skyOn === b.skyOn && a.skyRotation === b.skyRotation;
}

/** Stable snapshot for useSyncExternalStore until a setter runs. */
export function getPreviewSkyPrefs() {
  return state;
}

export function setPreviewSkyPrefs(partial = {}) {
  const next = applyPartial(state, partial);
  if (same(next, state)) return state;
  state = next;
  writeStored(state);
  emit();
  return state;
}

export function subscribePreviewSkyPrefs(listener) {
  LISTENERS.add(listener);
  return () => LISTENERS.delete(listener);
}

/** Tests only — reset memory + storage to None, Sky off. */
export function resetPreviewSkyPrefsForTests() {
  state = fromStored();
  try {
    localStorage.removeItem(STORAGE_KEY);
    clearLegacyKeys();
  } catch { /* ignore */ }
  emit();
  return state;
}

/** Tests only — re-read storage (simulates a full page load). */
export function rehydratePreviewSkyPrefsForTests() {
  state = readStored();
  emit();
  return state;
}
