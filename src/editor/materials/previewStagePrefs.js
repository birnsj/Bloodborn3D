/**
 * Remembered Materials / Visual FX preview display flags.
 * Shape chips stay exclusive modes; Floor / Orbit / Pivot / Fog / PP live on Show.
 */
import { PREVIEW_SHAPES } from './previewDisplayOptions.js';

const MATERIAL_KEY = 'bloodbound.editor.materialPreview.v1';
const PARTICLE_KEY = 'bloodbound.editor.particlePreview.v1';
const SHAPE_IDS = new Set(PREVIEW_SHAPES.map((s) => s.id));
const LISTENERS = new Set();

const MATERIAL_DEFAULTS = Object.freeze({ shape: 'sphere', showFloor: true });
const PARTICLE_DEFAULTS = Object.freeze({
  classicOrbit: false,
  showFloor: true,
  showPivot: false,
  showFog: false,
  showPostProcessing: false,
});

function canStore() {
  try {
    return typeof localStorage !== 'undefined';
  } catch {
    return false;
  }
}

function readJson(key) {
  if (!canStore()) return null;
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function writeJson(key, value) {
  if (!canStore()) return;
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* ignore quota / private mode */
  }
}

function fromMaterial(raw = {}) {
  const shape = SHAPE_IDS.has(raw.shape) ? raw.shape : MATERIAL_DEFAULTS.shape;
  return {
    shape,
    showFloor: typeof raw.showFloor === 'boolean' ? raw.showFloor : MATERIAL_DEFAULTS.showFloor,
  };
}

function fromParticle(raw = {}) {
  return {
    classicOrbit: typeof raw.classicOrbit === 'boolean' ? raw.classicOrbit : PARTICLE_DEFAULTS.classicOrbit,
    showFloor: typeof raw.showFloor === 'boolean' ? raw.showFloor : PARTICLE_DEFAULTS.showFloor,
    showPivot: typeof raw.showPivot === 'boolean' ? raw.showPivot : PARTICLE_DEFAULTS.showPivot,
    showFog: typeof raw.showFog === 'boolean' ? raw.showFog : PARTICLE_DEFAULTS.showFog,
    showPostProcessing: typeof raw.showPostProcessing === 'boolean'
      ? raw.showPostProcessing
      : PARTICLE_DEFAULTS.showPostProcessing,
  };
}

let materialState = fromMaterial(readJson(MATERIAL_KEY) || {});
let particleState = fromParticle(readJson(PARTICLE_KEY) || {});

function emit() {
  for (const listener of LISTENERS) {
    try { listener(); } catch { /* ignore */ }
  }
}

export function getMaterialPreviewPrefs() {
  return materialState;
}

export function getParticlePreviewPrefs() {
  return particleState;
}

export function setMaterialPreviewPrefs(partial = {}) {
  const next = fromMaterial({ ...materialState, ...partial });
  if (next.shape === materialState.shape && next.showFloor === materialState.showFloor) {
    return materialState;
  }
  materialState = next;
  writeJson(MATERIAL_KEY, materialState);
  emit();
  return materialState;
}

export function setParticlePreviewPrefs(partial = {}) {
  const next = fromParticle({ ...particleState, ...partial });
  if (
    next.classicOrbit === particleState.classicOrbit
    && next.showFloor === particleState.showFloor
    && next.showPivot === particleState.showPivot
    && next.showFog === particleState.showFog
    && next.showPostProcessing === particleState.showPostProcessing
  ) {
    return particleState;
  }
  particleState = next;
  writeJson(PARTICLE_KEY, particleState);
  emit();
  return particleState;
}

export function subscribePreviewStagePrefs(listener) {
  LISTENERS.add(listener);
  return () => LISTENERS.delete(listener);
}

/** Tests only — defaults + clear storage. */
export function resetPreviewStagePrefsForTests() {
  materialState = { ...MATERIAL_DEFAULTS };
  particleState = { ...PARTICLE_DEFAULTS };
  if (canStore()) {
    try {
      localStorage.removeItem(MATERIAL_KEY);
      localStorage.removeItem(PARTICLE_KEY);
    } catch { /* ignore */ }
  }
  emit();
  return { material: materialState, particle: particleState };
}

/** Tests only — re-read storage (simulates a reload). */
export function rehydratePreviewStagePrefsForTests() {
  materialState = fromMaterial(readJson(MATERIAL_KEY) || {});
  particleState = fromParticle(readJson(PARTICLE_KEY) || {});
  emit();
  return { material: materialState, particle: particleState };
}
