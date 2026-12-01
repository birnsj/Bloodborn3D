/**
 * Shared preview-overlay toggles.
 * Measuring rig: Animation and Meshy height ruler.
 * Show Rig: skeleton overlay on Characters, Animation, and Meshy.
 * Session-only: the same checkbox state follows you between those screens.
 */

const LISTENERS = new Set();

let state = { show: false, showRig: true };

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

/** Height ruler is Animation + Meshy. Characters keeps its own Scale marks toggle. */
export function measuringRigBarVisible(workspace, providerId) {
  return workspace === 'animation' || (workspace === 'ai' && providerId === 'meshy');
}
