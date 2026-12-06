import { ASSET_DRAG_MIME } from '../../assets/assetCatalog.js';
import { isContentCategory } from '../../assets/contentFolders.js';
import { dataTransferHasType } from '../dnd/listDropEdge.js';

/**
 * Drop Asset Viewer tiles onto Content Browser folder rows (moves the file on disk through the
 * existing `move-asset` folder op). Kept free of React so the rules are unit-testable.
 */

/**
 * Drag payload for a content folder. Set by the Content Browser tree rows and by the Asset
 * Viewer's sub-folder tiles; read by the tree's folder-row drop targets.
 */
export const CONTENT_FOLDER_DRAG = 'application/x-bloodbound-content-folder';

/** True while the pointer carries an Asset Viewer tile. */
export function dataTransferHasAssetDrag(dataTransfer) {
  return dataTransferHasType(dataTransfer, [ASSET_DRAG_MIME]);
}

/**
 * Categories are section headers, not real folders, so assets cannot land in them.
 * @param {string} folderPath
 * @param {object | null | undefined} folderMeta
 */
export function canDropAssetsIntoFolder(folderPath, folderMeta) {
  if (!folderPath) return false;
  return !isContentCategory(folderPath, folderMeta);
}

/**
 * Asset ids carried by a drop. Dragging a tile that belongs to a multi-selection moves the whole
 * selection (matches the Asset Viewer "Move N To Folder" menu); dragging an unselected tile moves
 * only that tile.
 * @param {DataTransfer | null | undefined} dataTransfer
 * @param {string[]} selectedAssetIds
 * @returns {string[]}
 */
export function assetIdsFromDrop(dataTransfer, selectedAssetIds = []) {
  if (!dataTransfer) return [];
  let id = '';
  try {
    const raw = dataTransfer.getData(ASSET_DRAG_MIME);
    if (raw) id = String(JSON.parse(raw)?.id || '');
  } catch {
    id = '';
  }
  if (!id) id = String(dataTransfer.getData('text/plain') || '').trim();
  if (!id) return [];
  const selected = Array.isArray(selectedAssetIds) ? selectedAssetIds : [];
  if (selected.length > 1 && selected.includes(id)) return [...selected];
  return [id];
}

/**
 * Split dropped ids into assets that need to move and ones already in the target folder.
 * @param {string[]} ids
 * @param {string} targetFolder
 * @param {Array<{ id: string, folder?: string }>} assets registry assets
 * @returns {{ toMove: Array<{ id: string, name: string }>, alreadyThere: number }}
 */
export function planAssetFolderMove(ids, targetFolder, assets) {
  const byId = new Map((assets || []).map((a) => [a.id, a]));
  const toMove = [];
  let alreadyThere = 0;
  for (const id of ids || []) {
    const asset = byId.get(id);
    if (!asset) continue;
    if (asset.folder === targetFolder) {
      alreadyThere += 1;
      continue;
    }
    toMove.push({ id, name: asset.name || id });
  }
  return { toMove, alreadyThere };
}
