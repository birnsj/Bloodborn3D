/** Which prefab the Prefab Editor window is editing (not actor selection). */

import { routeAssetChange } from '../persistence/assetCloseGuard.js';

let assetId = null;
const listeners = new Set();

export function getPrefabEditorAssetId() {
  return assetId;
}

/**
 * A dirty editor asks first (see routeAssetChange). `force` is for callers that already asked.
 * @returns {true | Promise<boolean>}
 */
export function setPrefabEditorAssetId(id, { force = false } = {}) {
  const next = id || null;
  if (assetId === next) return true;
  if (!force) return routeAssetChange('prefabEditor', () => apply(next));
  apply(next);
  return true;
}

function apply(next) {
  if (assetId === next) return;
  assetId = next;
  for (const fn of listeners) {
    try {
      fn(assetId);
    } catch {
      /* ignore */
    }
  }
}

export function subscribePrefabEditorAsset(listener) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
