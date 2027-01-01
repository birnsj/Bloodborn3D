/** Lightweight selection state for Characters workspace + Meshy handoff. */

import { DEFAULT_CONTROLLER_ASSET_ID } from '../../assets/playControllerAssets.js';
import {
  allowGuardedAssetChange,
  routeAssetChange,
} from '../persistence/assetCloseGuard.js';

const LISTENERS = new Set();

let state = {
  selectedId: null,
  selectedControllerId: DEFAULT_CONTROLLER_ASSET_ID,
};

/** Prefab-only switch prompt while Avatars is mounted. Close still uses charactersEditor. */
let prefabSwitchGuard = null;
/** Controller-only switch prompt while Avatars is mounted. */
let controllerSwitchGuard = null;
let pendingControllerChange = null;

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

export function bindAvatarsPrefabSwitchGuard(guard) {
  prefabSwitchGuard = guard || null;
  return () => {
    if (prefabSwitchGuard === guard) prefabSwitchGuard = null;
  };
}

export function bindAvatarsControllerSwitchGuard(guard) {
  controllerSwitchGuard = guard || null;
  return () => {
    if (controllerSwitchGuard === guard) controllerSwitchGuard = null;
  };
}

async function askPrefabSwitch() {
  if (prefabSwitchGuard) return allowGuardedAssetChange(prefabSwitchGuard);
  return true;
}

/**
 * Unsaved Prefab edits are asked about first (see routeAssetChange). `force` is for callers that
 * already asked, or whose Prefab has nothing left to save. Controller dirtiness does not block
 * a Character switch.
 * @returns {true | Promise<boolean>}
 */
export function setCharactersSelection(id, { force = false } = {}) {
  const next = id || null;
  const apply = () => {
    state = { ...state, selectedId: next };
    emit();
  };
  if (!force && next !== state.selectedId) {
    if (prefabSwitchGuard) {
      return askPrefabSwitch().then((ok) => {
        if (ok) apply();
        return ok;
      });
    }
    return routeAssetChange('charactersEditor', apply);
  }
  apply();
  return true;
}

/** Ask before New Character when the Prefab draft is dirty. */
export async function allowCharactersPrefabChange() {
  if (prefabSwitchGuard) return allowGuardedAssetChange(prefabSwitchGuard);
  const { allowAssetChange } = await import('../persistence/assetCloseGuard.js');
  return allowAssetChange('charactersEditor');
}

/**
 * Unsaved Controller edits are asked about first. A dirty Character Prefab stays open.
 * @returns {true | Promise<boolean>}
 */
export function setControllersSelection(id, { force = false } = {}) {
  const next = id || DEFAULT_CONTROLLER_ASSET_ID;
  const apply = () => {
    // Keep the selected Character — Controllers only swap play/pawn hierarchy;
    // the Character mesh stays on the Mesh node.
    state = {
      ...state,
      selectedControllerId: next,
    };
    emit();
  };
  if (force || next === state.selectedControllerId) {
    apply();
    return state;
  }
  if (!controllerSwitchGuard) {
    apply();
    return state;
  }
  if (pendingControllerChange) {
    pendingControllerChange.apply = apply;
    return pendingControllerChange.promise;
  }
  const entry = { apply, promise: null };
  pendingControllerChange = entry;
  entry.promise = allowGuardedAssetChange(controllerSwitchGuard).then(
    (ok) => {
      pendingControllerChange = null;
      if (ok) entry.apply();
      return ok;
    },
    () => {
      pendingControllerChange = null;
      return false;
    },
  );
  return entry.promise;
}
