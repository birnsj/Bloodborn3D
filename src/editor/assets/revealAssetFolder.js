import { findAsset } from '../../assets/AssetRegistry.js';

/**
 * "Navigate to Asset Folder": right-click menus ask for an asset's folder to be shown in the
 * Content Browser / Asset Viewer. Menus only dispatch this event (the way Focus Selection does),
 * so they need no editor or asset-browser context; AssetFolderRevealListener does the navigation.
 */
export const REVEAL_ASSET_FOLDER_EVENT = 'bb:reveal-asset-folder';
export const NAVIGATE_TO_ASSET_FOLDER_LABEL = 'Navigate to Asset Folder';

export function requestRevealAssetFolder(assetId) {
  if (!assetId || typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(REVEAL_ASSET_FOLDER_EVENT, { detail: { assetId } }));
}

/** Same idea for the file on disk: "Open in Explorer" selects the asset's file in its folder. */
export const REVEAL_ASSET_IN_EXPLORER_EVENT = 'bb:reveal-asset-in-explorer';
export const OPEN_IN_EXPLORER_LABEL = 'Open in Explorer';

export function requestRevealAssetInExplorer(assetId) {
  if (!assetId || typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(REVEAL_ASSET_IN_EXPLORER_EVENT, { detail: { assetId } }));
}

/**
 * The project asset a placed actor came from: its static mesh asset, else the prefab it is an
 * instance of. Null for actors with no source asset (brushes, lights, folders).
 */
export function actorSourceAssetId(actor) {
  const meshAssetId = actor?.getComponent?.('StaticMesh')?.assetId;
  if (meshAssetId) return String(meshAssetId);
  const prefabId = actor?.prefab?.prefabId;
  return prefabId ? String(prefabId) : null;
}

/** Parent folders of a '/' path, outermost first: 'A/B/C' gives ['A', 'A/B']. */
export function folderAncestorPaths(path) {
  const parts = String(path || '').split('/').filter(Boolean);
  const out = [];
  for (let i = 1; i < parts.length; i += 1) out.push(parts.slice(0, i).join('/'));
  return out;
}

/** { assetId, folder } for an asset in the registry, or null when it is missing or has no folder. */
export function resolveRevealTarget(registry, assetId) {
  const entry = findAsset(registry, assetId);
  if (!entry?.folder) return null;
  return { assetId: entry.id, folder: entry.folder };
}
