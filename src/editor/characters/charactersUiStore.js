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
  // Keep the selected Character — Controllers only swap play/pawn hierarchy;
  // the Character mesh stays on the Mesh node.
  state = {
    ...state,
    selectedControllerId: id || DEFAULT_CONTROLLER_ASSET_ID,
  };
  emit();
  return state;
}
