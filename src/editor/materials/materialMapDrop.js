import {
  ASSET_DRAG_MIME,
  ASSET_DRAG_MIME_TEXTURE,
  TEXTURE_LIBRARY_DRAG_MIME,
} from '../../assets/assetCatalog.js';

/** True when the drag advertises a texture-specific mime (not bare asset JSON). */
export function dataTransferHasTexture(dataTransfer) {
  const types = [...(dataTransfer?.types || [])];
  // During dragover, getData is empty — only kind-specific types are trustworthy.
  // Bare ASSET_DRAG_MIME is also set for meshes/materials and must not light map slots.
  return types.includes(ASSET_DRAG_MIME_TEXTURE)
    || types.includes(TEXTURE_LIBRARY_DRAG_MIME);
}

/** Resolve a texture asset id from a Materials / Content Browser drag payload. */
export function textureIdFromDataTransfer(dataTransfer, textureIds = null) {
  if (!dataTransfer) return null;
  const fromLib = String(dataTransfer.getData(TEXTURE_LIBRARY_DRAG_MIME) || '').trim();
  const fromKind = String(dataTransfer.getData(ASSET_DRAG_MIME_TEXTURE) || '').trim();
  let fromAsset = '';
  try {
    const raw = dataTransfer.getData(ASSET_DRAG_MIME);
    if (raw) {
      const payload = JSON.parse(raw);
      const kind = payload?.kind || payload?.type;
      if (kind === 'texture' && payload?.id) fromAsset = String(payload.id);
    }
  } catch {
    /* ignore */
  }
  const candidate = fromLib || fromKind || fromAsset;
  if (!candidate) return null;
  if (textureIds && !textureIds.has(candidate)) return null;
  return candidate;
}
