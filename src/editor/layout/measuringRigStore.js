/**
 * Shared preview-overlay toggles.
 * Measuring rig: height ruler on every 3D display (Show → Measuring).
 * Show Rig: skeleton overlay on Characters, Animation, and Meshy.
 * Show Weights: skin-weight vertex colors on Characters and Animation.
 * Show Grid: floor grid on Animation (and any preview that wires it).
 * Classic Orbit: LMB orbit / RMB pan (old preview) instead of Level-like camera.
 * Display mode (including Wireframe) is the View chip on each preview pane.
 * Preview IK: Plant feet / hands / look-at (+ per-feature strength, L/R, floor offset) —
 *   Characters and Animation session flags in the inspector (editor preview only).
 * Sky on/off lives in previewSkyPrefs. Ground and shadows stay on.
 * Camera view: Characters Controllers floating window from the hierarchy camera.
 * Show flags persist in localStorage; Preview IK stays session-only.
 */

const LISTENERS = new Set();
const STORAGE_KEY = 'bloodbound.editor.previewOverlays.v1';
const PERSIST_KEYS = ['show', 'showRig', 'showWeights', 'showGrid', 'classicOrbit', 'showCameraView'];

const DEFAULT_STATE = {
  show: false,
  showRig: true,
  showWeights: false,
  showWireframe: false,
  showGrid: true,
  /** When true: classic LMB orbit; when false: Level-like RMB look / Ctrl+orbit. */
  classicOrbit: false,
  plantFeet: false,
  plantLeft: true,
  plantRight: true,
  plantFeetBlend: 1,
  plantFloorOffset: 0,
  plantHands: false,
  plantHandLeft: true,
  plantHandRight: true,
  plantHandsBlend: 1,
  lookAt: false,
  lookAtBlend: 1,
  showSkyRig: false,
  showCameraView: false,
};

function canStore() {
  try {
    return typeof localStorage !== 'undefined';
  } catch {
    return false;
  }
}

function readStored() {
  if (!canStore()) return {};
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    const next = {};
    for (const key of PERSIST_KEYS) {
      if (typeof parsed?.[key] === 'boolean') next[key] = parsed[key];
    }
    return next;
  } catch {
    return {};
  }
}

function writeStored(next) {
  if (!canStore()) return;
  try {
    const payload = {};
    for (const key of PERSIST_KEYS) payload[key] = Boolean(next[key]);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
  } catch {
    /* ignore quota / private mode */
  }
}

let state = { ...DEFAULT_STATE, ...readStored() };

function emit() {
  for (const listener of LISTENERS) {
    try { listener(state); } catch { /* ignore */ }
  }
}

function clamp01(n, fallback = 1) {
  const v = Number(n);
  if (!Number.isFinite(v)) return fallback;
  return Math.max(0, Math.min(1, v));
}

/** Stable snapshot for useSyncExternalStore — same object until a setter runs. */
export function getMeasuringRigState() {
  return state;
}

export function setMeasuringRigVisible(show) {
  const next = Boolean(show);
  if (state.show === next) return state;
  state = { ...state, show: next };
  writeStored(state);
  emit();
  return state;
}

export function setShowRigVisible(showRig) {
  const next = Boolean(showRig);
  if (state.showRig === next) return state;
  state = { ...state, showRig: next };
  writeStored(state);
  emit();
  return state;
}

export function setShowWeightsVisible(showWeights) {
  const next = Boolean(showWeights);
  if (state.showWeights === next) return state;
  state = { ...state, showWeights: next };
  writeStored(state);
  emit();
  return state;
}

export function setShowWireframeVisible(showWireframe) {
  const next = Boolean(showWireframe);
  if (state.showWireframe === next) return state;
  state = { ...state, showWireframe: next };
  emit();
  return state;
}

export function setShowGridVisible(showGrid) {
  const next = Boolean(showGrid);
  if (state.showGrid === next) return state;
  state = { ...state, showGrid: next };
  writeStored(state);
  emit();
  return state;
}

export function setClassicOrbitVisible(classicOrbit) {
  const next = Boolean(classicOrbit);
  if (state.classicOrbit === next) return state;
  state = { ...state, classicOrbit: next };
  writeStored(state);
  emit();
  return state;
}

export function setPlantFeetVisible(plantFeet) {
  const next = Boolean(plantFeet);
  if (state.plantFeet === next) return state;
  state = { ...state, plantFeet: next };
  emit();
  return state;
}

export function setPlantLeftVisible(plantLeft) {
  const next = Boolean(plantLeft);
  if (state.plantLeft === next) return state;
  state = { ...state, plantLeft: next };
  emit();
  return state;
}

export function setPlantRightVisible(plantRight) {
  const next = Boolean(plantRight);
  if (state.plantRight === next) return state;
  state = { ...state, plantRight: next };
  emit();
  return state;
}

export function setPlantFeetBlend(plantFeetBlend) {
  const next = clamp01(plantFeetBlend, 1);
  if (state.plantFeetBlend === next) return state;
  state = { ...state, plantFeetBlend: next };
  emit();
  return state;
}

export function setPlantFloorOffset(plantFloorOffset) {
  const v = Number(plantFloorOffset);
  const next = Number.isFinite(v) ? v : 0;
  if (state.plantFloorOffset === next) return state;
  state = { ...state, plantFloorOffset: next };
  emit();
  return state;
}

export function setPlantHandsVisible(plantHands) {
  const next = Boolean(plantHands);
  if (state.plantHands === next) return state;
  state = { ...state, plantHands: next };
  emit();
  return state;
}

export function setPlantHandLeftVisible(plantHandLeft) {
  const next = Boolean(plantHandLeft);
  if (state.plantHandLeft === next) return state;
  state = { ...state, plantHandLeft: next };
  emit();
  return state;
}

export function setPlantHandRightVisible(plantHandRight) {
  const next = Boolean(plantHandRight);
  if (state.plantHandRight === next) return state;
  state = { ...state, plantHandRight: next };
  emit();
  return state;
}

export function setPlantHandsBlend(plantHandsBlend) {
  const next = clamp01(plantHandsBlend, 1);
  if (state.plantHandsBlend === next) return state;
  state = { ...state, plantHandsBlend: next };
  emit();
  return state;
}

export function setLookAtVisible(lookAt) {
  const next = Boolean(lookAt);
  if (state.lookAt === next) return state;
  state = { ...state, lookAt: next };
  emit();
  return state;
}

export function setLookAtBlend(lookAtBlend) {
  const next = clamp01(lookAtBlend, 1);
  if (state.lookAtBlend === next) return state;
  state = { ...state, lookAtBlend: next };
  emit();
  return state;
}

export function setShowSkyRigVisible(showSkyRig) {
  const next = Boolean(showSkyRig);
  if (state.showSkyRig === next) return state;
  state = { ...state, showSkyRig: next };
  emit();
  return state;
}

export function setShowCameraViewVisible(showCameraView) {
  const next = Boolean(showCameraView);
  if (state.showCameraView === next) return state;
  state = { ...state, showCameraView: next };
  writeStored(state);
  emit();
  return state;
}

export function subscribeMeasuringRig(listener) {
  LISTENERS.add(listener);
  return () => LISTENERS.delete(listener);
}

function blendOf(rig, key) {
  return Number.isFinite(Number(rig[key])) ? Number(rig[key]) : 1;
}

/** Props for MeshyModelPreview / PreviewIkControls from measuring-rig state. */
export function getPreviewIkProps(rig = state) {
  return {
    plantFeet: Boolean(rig.plantFeet),
    plantLeft: rig.plantLeft !== false,
    plantRight: rig.plantRight !== false,
    plantFeetBlend: blendOf(rig, 'plantFeetBlend'),
    plantFloorOffset: Number.isFinite(Number(rig.plantFloorOffset))
      ? Number(rig.plantFloorOffset)
      : 0,
    plantHands: Boolean(rig.plantHands),
    plantHandLeft: rig.plantHandLeft !== false,
    plantHandRight: rig.plantHandRight !== false,
    plantHandsBlend: blendOf(rig, 'plantHandsBlend'),
    lookAt: Boolean(rig.lookAt),
    lookAtBlend: blendOf(rig, 'lookAtBlend'),
  };
}

/** Callback props that write preview IK into measuringRigStore. */
export const previewIkStoreHandlers = Object.freeze({
  onPlantFeet: setPlantFeetVisible,
  onPlantLeft: setPlantLeftVisible,
  onPlantRight: setPlantRightVisible,
  onPlantFeetBlend: setPlantFeetBlend,
  onPlantFloorOffset: setPlantFloorOffset,
  onPlantHands: setPlantHandsVisible,
  onPlantHandLeft: setPlantHandLeftVisible,
  onPlantHandRight: setPlantHandRightVisible,
  onPlantHandsBlend: setPlantHandsBlend,
  onLookAt: setLookAtVisible,
  onLookAtBlend: setLookAtBlend,
});

/** Characters / Animation authoring bar. Mesh-provider overlays live on Show. */
export function previewOverlayBarVisible(workspace, providerId, presence = null) {
  void providerId;
  return workspace === 'characters'
    || workspace === 'animation'
    || Boolean(presence?.charactersEditor || presence?.animationEditor);
}

/** Tests only — restore defaults and clear persisted Show flags. */
export function resetMeasuringRigStoreForTests() {
  state = { ...DEFAULT_STATE };
  if (canStore()) {
    try { localStorage.removeItem(STORAGE_KEY); } catch { /* ignore */ }
  }
  emit();
  return state;
}

/** Tests only — re-read storage (simulates a reload). */
export function rehydrateMeasuringRigStoreForTests() {
  state = { ...DEFAULT_STATE, ...readStored() };
  emit();
  return state;
}

