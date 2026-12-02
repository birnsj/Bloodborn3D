/** Which material the Material Editor window is editing (not actor selection). */

let assetId = null;
const listeners = new Set();

export function getMaterialEditorAssetId() {
  return assetId;
}

export function setMaterialEditorAssetId(id) {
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

export function subscribeMaterialEditorAsset(listener) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
