/** Which material the Material Editor window is editing (not actor selection). */

import { routeAssetChange } from '../persistence/assetCloseGuard.js';

let assetId = null;
const listeners = new Set();

export function getMaterialEditorAssetId() {
  return assetId;
}

/**
 * A dirty editor asks first (see routeAssetChange). `force` is for callers that already asked, or
 * whose draft has nothing left to save.
 * @returns {true | Promise<boolean>}
 */
export function setMaterialEditorAssetId(id, { force = false } = {}) {
  const next = id || null;
  if (assetId === next) return true;
  if (!force) return routeAssetChange('materialEditor', () => apply(next));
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

export function subscribeMaterialEditorAsset(listener) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
