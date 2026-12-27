/** Lightweight selection state for Characters workspace + Meshy handoff. */

import { DEFAULT_CONTROLLER_ASSET_ID } from '../../assets/playControllerAssets.js';
import { routeAssetChange } from '../persistence/assetCloseGuard.js';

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

/**
 * Unsaved Prefab edits are asked about first (see routeAssetChange). `force` is for callers that
 * already asked, or whose Prefab has nothing left to save.
 * @returns {true | Promise<boolean>}
 */
export function setCharactersSelection(id, { force = false } = {}) {
  const next = id || null;
  const apply = () => {
    state = { ...state, selectedId: next };
    emit();
  };
  if (!force && next !== state.selectedId) return routeAssetChange('charactersEditor', apply);
  apply();
  return true;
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
