import { ASSET_DRAG_MIME } from '../../assets/assetCatalog.js';
import { findAsset } from '../../assets/AssetRegistry.js';

const PLACEABLE = new Set(['mesh', 'prefab', 'particle']);

/** True when an Asset Viewer drag may place onto the Prefab Editor map. */
export function dataTransferHasPrefabEditorDrop(dataTransfer) {
  const types = [...(dataTransfer?.types || [])];
  return types.includes(ASSET_DRAG_MIME);
}

/**
 * Resolve a mesh, prefab, or particle FX drop onto the Prefab Editor map.
 * @returns {{ action: 'place', assetKind: string, assetId: string, label: string, entry: object } | { error: string } | null}
 */
export function prefabEditorDropFromDataTransfer(dataTransfer, registry) {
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
  if (!PLACEABLE.has(kind)) {
    return { error: `Drop a mesh, prefab, or particle FX onto the Prefab (got ${kind || 'unknown'}).` };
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
