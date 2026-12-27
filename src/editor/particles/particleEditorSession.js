/** Which particle system the Particle Editor window is editing. */

import { routeAssetChange } from '../persistence/assetCloseGuard.js';

const SESSION_KEY = 'bb.particleEditorAssetId';

function readStoredAssetId() {
  try {
    return globalThis.localStorage?.getItem(SESSION_KEY) || null;
  } catch {
    return null;
  }
}

function writeStoredAssetId(id) {
  try {
    if (!globalThis.localStorage) return;
    if (id) globalThis.localStorage.setItem(SESSION_KEY, id);
    else globalThis.localStorage.removeItem(SESSION_KEY);
  } catch {
    /* ignore quota / private mode */
  }
}

let assetId = readStoredAssetId();
const listeners = new Set();

export function getParticleEditorAssetId() {
  return assetId;
}

/**
 * A dirty editor asks first (see routeAssetChange). `force` is for callers that already asked, or
 * whose draft has nothing left to save.
 * @returns {true | Promise<boolean>}
 */
export function setParticleEditorAssetId(id, { force = false } = {}) {
  const next = id || null;
  if (assetId === next) return true;
  if (!force) return routeAssetChange('particleEditor', () => apply(next));
  apply(next);
  return true;
}

function apply(next) {
  if (assetId === next) return;
  assetId = next;
  writeStoredAssetId(assetId);
  for (const fn of listeners) {
    try {
      fn(assetId);
    } catch {
      /* ignore */
    }
  }
}

export function subscribeParticleEditorAsset(listener) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
