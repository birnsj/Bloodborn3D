/** Which skybox the Skybox Editor window is editing. */

let assetId = null;
const listeners = new Set();

export function getSkyboxEditorAssetId() {
  return assetId;
}

export function setSkyboxEditorAssetId(id) {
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

export function subscribeSkyboxEditorAsset(listener) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
