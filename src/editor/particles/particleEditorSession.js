/** Which particle system the Particle Editor window is editing. */

let assetId = null;
const listeners = new Set();

export function getParticleEditorAssetId() {
  return assetId;
}

export function setParticleEditorAssetId(id) {
  const next = id || null;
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

export function subscribeParticleEditorAsset(listener) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
