/**
 * Shared preview-overlay toggles.
 * Measuring rig: Characters, Animation, and Meshy height ruler.
 * Show Rig: skeleton overlay on Characters, Animation, and Meshy.
 * Sky / ground: procedural sky + ground; Light slider becomes sun orbit.
 * Shadow: Characters and Animation previews cast onto the ground disc.
 * Camera view: Characters Controllers floating window from the hierarchy camera.
 * Session-only: the same checkbox state follows you between those screens.
 */

const LISTENERS = new Set();

let state = {
  show: false,
  showRig: true,
  showSkyRig: false,
  showShadow: false,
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

export function setShowSkyRigVisible(showSkyRig) {
  const next = Boolean(showSkyRig);
  if (state.showSkyRig === next) return state;
  state = { ...state, showSkyRig: next };
  emit();
  return state;
}

export function setShowShadowVisible(showShadow) {
  const next = Boolean(showShadow);
  if (state.showShadow === next) return state;
  state = { ...state, showShadow: next };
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

/** Characters, Animation, and AI Assets while Meshy is selected. */
export function previewOverlayBarVisible(workspace, providerId) {
  return workspace === 'characters'
    || workspace === 'animation'
    || (workspace === 'ai' && providerId === 'meshy');
}

/** Height ruler on Characters, Animation, and Meshy. */
export function measuringRigBarVisible(workspace, providerId) {
  return workspace === 'characters'
    || workspace === 'animation'
    || (workspace === 'ai' && providerId === 'meshy');
}
