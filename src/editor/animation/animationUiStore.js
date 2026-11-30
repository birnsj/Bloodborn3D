/** Selection for Animation workspace (survives remounts within the session). */

const LISTENERS = new Set();

let state = {
  selectedId: null,
  targetCharacterId: null,
};

function emit() {
  for (const listener of LISTENERS) {
    try { listener(state); } catch { /* ignore */ }
  }
}

/** Stable snapshot for useSyncExternalStore — same object until a setter runs. */
export function getAnimationUiState() {
  return state;
}

export function setAnimationSelection(id) {
  const next = id || null;
  if (state.selectedId === next) return state;
  state = { ...state, selectedId: next };
  emit();
  return state;
}

export function setAnimationTargetCharacter(id) {
  const next = id || null;
  if (state.targetCharacterId === next) return state;
  state = { ...state, targetCharacterId: next };
  emit();
  return state;
}

export function subscribeAnimationUi(listener) {
  LISTENERS.add(listener);
  return () => LISTENERS.delete(listener);
}
