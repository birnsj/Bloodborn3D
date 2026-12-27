/** Which lensflare the Lensflare Editor window is editing. */

import { routeAssetChange } from '../persistence/assetCloseGuard.js';

let assetId = null;
const listeners = new Set();

export function getLensflareEditorAssetId() {
  return assetId;
}

/**
 * A dirty editor asks first (see routeAssetChange). `force` is for callers that already asked, or
 * whose draft has nothing left to save.
 * @returns {true | Promise<boolean>}
 */
export function setLensflareEditorAssetId(id, { force = false } = {}) {
  const next = id || null;
  if (assetId === next) return true;
  if (!force) return routeAssetChange('lensflareEditor', () => apply(next));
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

export function subscribeLensflareEditorAsset(listener) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
