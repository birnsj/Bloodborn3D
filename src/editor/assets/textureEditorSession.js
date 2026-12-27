/** Which texture the Texture Editor dock panel is editing (not actor selection). */

import { routeAssetChange } from '../persistence/assetCloseGuard.js';

let assetId = null;
const listeners = new Set();

export function getTextureEditorAssetId() {
  return assetId;
}

/**
 * A dirty editor asks first (see routeAssetChange). `force` is for callers that already asked, or
 * whose draft has nothing left to save.
 * @returns {true | Promise<boolean>}
 */
export function setTextureEditorAssetId(id, { force = false } = {}) {
  const next = id || null;
  if (assetId === next) return true;
  if (!force) return routeAssetChange('textureEditor', () => apply(next));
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

export function subscribeTextureEditorAsset(listener) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
