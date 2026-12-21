import { ASSET_DRAG_MIME } from '../../assets/assetCatalog.js';
import { findAsset } from '../../assets/AssetRegistry.js';
import { isSkeletalMeshAsset } from './skeletalMeshAssets.js';

const PLACEABLE = new Set(['mesh', 'prefab', 'particle']);

export function dataTransferHasCharacterMapDrop(dataTransfer) {
  const types = [...(dataTransfer?.types || [])];
  return types.includes(ASSET_DRAG_MIME);
}

/**
 * Characters preview drop: a skeletal mesh still assigns the body. Other Level
 * placeables go onto the character's editor map.
 */
export function characterMapDropFromDataTransfer(dataTransfer, registry) {
  if (!dataTransfer || !registry) return null;
  let payload = null;
  try {
    const raw = dataTransfer.getData(ASSET_DRAG_MIME);
    if (raw) payload = JSON.parse(raw);
  } catch {
    payload = null;
  }
  const id = String(payload?.id || dataTransfer.getData('text/plain') || '').trim();
  if (!id) return null;
  const entry = findAsset(registry, id);
  const kind = payload?.kind || payload?.type || entry?.kind;
  if (kind === 'mesh' && entry && isSkeletalMeshAsset(entry)) {
    return { action: 'assign-mesh', meshAssetId: id, label: payload?.name || entry.name || id };
  }
  if (!PLACEABLE.has(kind)) {
    return { error: `Drop a mesh, prefab, or particle FX onto the character map (got ${kind || 'unknown'}).` };
  }
  if (!entry || entry.kind !== kind) {
    return { error: `${kind} “${id}” was not found.` };
  }
  return {
    action: 'place',
    assetKind: kind,
    assetId: id,
    label: payload?.name || entry.name || id,
    entry,
  };
}
