/** Which lensflare the Lensflare Editor window is editing. */

let assetId = null;
const listeners = new Set();

export function getLensflareEditorAssetId() {
  return assetId;
}

export function setLensflareEditorAssetId(id) {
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

export function subscribeLensflareEditorAsset(listener) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
