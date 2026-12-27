/** Which skybox the Skybox Editor window is editing. */

import { routeAssetChange } from '../persistence/assetCloseGuard.js';

let assetId = null;
const listeners = new Set();

export function getSkyboxEditorAssetId() {
  return assetId;
}

/**
 * A dirty editor asks first (see routeAssetChange). `force` is for callers that already asked, or
 * whose draft has nothing left to save.
 * @returns {true | Promise<boolean>}
 */
export function setSkyboxEditorAssetId(id, { force = false } = {}) {
  const next = id || null;
  if (assetId === next) return true;
  if (!force) return routeAssetChange('skyboxEditor', () => apply(next));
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

export function subscribeSkyboxEditorAsset(listener) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
