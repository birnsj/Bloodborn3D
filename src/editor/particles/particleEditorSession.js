/** Which particle system the Particle Editor window is editing. */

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

export function setParticleEditorAssetId(id) {
  const next = id || null;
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
