// Starts a drag of an asset tile: sets every drag payload the drop targets look for.
import {
  ASSET_DRAG_MIME,
  ASSET_DRAG_MIME_MATERIAL,
  ASSET_DRAG_MIME_TEXTURE,
  ASSET_DRAG_MIME_LENSFLARE,
  ASSET_DRAG_MIME_CONTROLLER,
  ASSET_DRAG_MIME_SKYBOX,
  ASSET_DRAG_MIME_PARTICLE,
} from '../../../assets/assetCatalog.js';

export function beginAssetDrag(event, asset) {
  if (!asset) return;
  const kind = asset.kind || asset.type;
  const payload = JSON.stringify({
    id: asset.id,
    name: asset.name,
    type: asset.type,
    kind,
    folder: asset.folder,
  });
  event.dataTransfer.setData(ASSET_DRAG_MIME, payload);
  event.dataTransfer.setData('text/plain', asset.id);
  // Kind markers so dragover can detect without getData (empty until drop).
  if (kind === 'material') {
    event.dataTransfer.setData(ASSET_DRAG_MIME_MATERIAL, asset.id);
  }
  if (kind === 'texture') {
    event.dataTransfer.setData(ASSET_DRAG_MIME_TEXTURE, asset.id);
  }
  if (kind === 'lensflare') {
    event.dataTransfer.setData(ASSET_DRAG_MIME_LENSFLARE, asset.id);
  }
  if (kind === 'controller') {
    event.dataTransfer.setData(ASSET_DRAG_MIME_CONTROLLER, asset.id);
  }
  if (kind === 'skybox') {
    event.dataTransfer.setData(ASSET_DRAG_MIME_SKYBOX, asset.id);
  }
  if (kind === 'particle') {
    event.dataTransfer.setData(ASSET_DRAG_MIME_PARTICLE, asset.id);
  }
  // Viewport/slot drops use "copy"; Content Browser folder rows use "move" (relocates the file).
  event.dataTransfer.effectAllowed = 'copyMove';
}
