/** Which texture the Texture Editor dock panel is editing (not actor selection). */

let assetId = null;
const listeners = new Set();

export function getTextureEditorAssetId() {
  return assetId;
}

export function setTextureEditorAssetId(id) {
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

export function subscribeTextureEditorAsset(listener) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
