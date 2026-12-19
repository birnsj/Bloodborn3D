import { ASSET_DRAG_MIME } from '../../assets/assetCatalog.js';
import { findAsset } from '../../assets/AssetRegistry.js';
import { isSkeletalMeshAsset } from './skeletalMeshAssets.js';

/** True when an Asset Viewer drag may assign a skeletal mesh on the Characters preview. */
export function dataTransferHasCharactersPreviewDrop(dataTransfer) {
  const types = [...(dataTransfer?.types || [])];
  return types.includes(ASSET_DRAG_MIME);
}

/**
 * Resolve a skeletal mesh assignment from an Asset Viewer drop onto the Characters preview.
 * @returns {{ meshAssetId: string, label: string } | { error: string } | null}
 */
export function charactersPreviewDropFromDataTransfer(dataTransfer, registry) {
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
  if (kind !== 'mesh') {
    return { error: 'Drop a skeletal mesh onto the Characters preview to assign it.' };
  }
  if (!entry || entry.kind !== 'mesh') {
    return { error: `Mesh “${id}” was not found.` };
  }
  if (!isSkeletalMeshAsset(entry)) {
    return { error: 'Characters need a skinned / rigged mesh. Static meshes cannot be assigned.' };
  }
  return {
    meshAssetId: id,
    label: payload?.name || entry.name || id,
  };
}
