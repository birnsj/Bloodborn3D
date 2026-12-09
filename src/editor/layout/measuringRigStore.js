/**
 * Shared preview-overlay toggles.
 * Measuring rig: Characters, Animation, and Meshy height ruler.
 * Show Rig: skeleton overlay on Characters, Animation, and Meshy.
 * Show Weights: skin-weight vertex colors on Characters and Animation.
 * Wireframe: mesh edges only on Characters and Animation.
 * Show Grid: floor grid on Animation (and any preview that wires it).
 * Sky on/off lives in previewSkyPrefs (the Sky checkbox). Ground and shadows stay on.
 * Camera view: Characters Controllers floating window from the hierarchy camera.
 * Session-only: the same checkbox state follows you between those screens.
 */

const LISTENERS = new Set();

let state = {
  show: false,
  showRig: true,
  showWeights: false,
  showWireframe: false,
  showGrid: true,
  showSkyRig: false,
  showCameraView: false,
};

function emit() {
  for (const listener of LISTENERS) {
    try { listener(state); } catch { /* ignore */ }
  }
}

/** Stable snapshot for useSyncExternalStore — same object until a setter runs. */
export function getMeasuringRigState() {
  return state;
}

export function setMeasuringRigVisible(show) {
  const next = Boolean(show);
  if (state.show === next) return state;
  state = { ...state, show: next };
  emit();
  return state;
}

export function setShowRigVisible(showRig) {
  const next = Boolean(showRig);
  if (state.showRig === next) return state;
  state = { ...state, showRig: next };
  emit();
  return state;
}

export function setShowWeightsVisible(showWeights) {
  const next = Boolean(showWeights);
  if (state.showWeights === next) return state;
  state = { ...state, showWeights: next };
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
  emit();
  return state;
}

export function subscribeMeasuringRig(listener) {
  LISTENERS.add(listener);
  return () => LISTENERS.delete(listener);
}

/** Characters, Animation, and AI Assets while Meshy or Tripo is selected. */
export function previewOverlayBarVisible(workspace, providerId) {
  return workspace === 'characters'
    || workspace === 'animation'
    || (workspace === 'ai' && (providerId === 'meshy' || providerId === 'tripo'));
}

/** Height ruler on Characters, Animation, Meshy, and Tripo. */
export function measuringRigBarVisible(workspace, providerId) {
  return workspace === 'characters'
    || workspace === 'animation'
    || (workspace === 'ai' && (providerId === 'meshy' || providerId === 'tripo'));
}
