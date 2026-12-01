/** Lightweight selection state for Characters workspace + Meshy handoff. */

import { DEFAULT_CONTROLLER_ASSET_ID } from '../../assets/playControllerAssets.js';

const LISTENERS = new Set();

let state = {
  selectedId: null,
  selectedControllerId: DEFAULT_CONTROLLER_ASSET_ID,
};

function emit() {
  for (const listener of LISTENERS) {
    try { listener(state); } catch { /* ignore */ }
  }
}

export function getCharactersUiState() {
  return state;
}

export function subscribeCharactersUi(listener) {
  LISTENERS.add(listener);
  return () => LISTENERS.delete(listener);
}

export function setCharactersSelection(id) {
  state = { ...state, selectedId: id || null };
  emit();
  return state;
}

export function setControllersSelection(id) {
  state = {
    ...state,
    selectedControllerId: id || DEFAULT_CONTROLLER_ASSET_ID,
    // Controllers are the default Characters setup — clear character so the
    // controller's pawn / play show in Hierarchy + Details.
    selectedId: null,
  };
  emit();
  return state;
}
