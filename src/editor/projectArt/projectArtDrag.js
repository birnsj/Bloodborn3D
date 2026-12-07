/** HTML5 drag payload for Project Art gallery → Collections. */
export const PROJECT_ART_ITEMS_DRAG_MIME = 'application/x-bloodbound-project-art-items';

/**
 * @param {string[]} selectedIds
 * @param {string} itemId
 * @returns {string[]}
 */
export function artDragItemIds(selectedIds, itemId) {
  const id = String(itemId || '');
  if (!id) return [];
  const selected = Array.isArray(selectedIds) ? selectedIds.map(String) : [];
  if (selected.includes(id) && selected.length > 1) return [...new Set(selected)];
  return [id];
}

/**
 * @param {DataTransfer} dataTransfer
 * @param {string[]} itemIds
 */
export function setProjectArtItemsDragData(dataTransfer, itemIds) {
  const ids = [...new Set((itemIds || []).map(String).filter(Boolean))];
  const payload = JSON.stringify({ itemIds: ids });
  dataTransfer.setData(PROJECT_ART_ITEMS_DRAG_MIME, payload);
  dataTransfer.setData('text/plain', ids.join(','));
  // Collections copy (the image stays put); Project Art folder rows move the file, like the
  // Content Browser. Both need to be allowed on the same drag.
  dataTransfer.effectAllowed = 'copyMove';
}

/** Folder an item lives in ('' = the Project Art root). */
export function artItemFolder(item) {
  const rel = String(item?.relativePath || '').replace(/\\/g, '/');
  const slash = rel.lastIndexOf('/');
  return slash < 0 ? '' : rel.slice(0, slash);
}

/**
 * Split dropped items into the ones that need to move into `targetFolder` and the rest.
 * Mirrors planAssetFolderMove for the Content Browser. Drive / read-only images cannot move.
 * @param {string[]} itemIds
 * @param {string} targetFolder '' = root
 * @param {object[]} items library items
 * @returns {{ toMove: object[], alreadyThere: number, readOnly: number }}
 */
export function planArtFolderMove(itemIds, targetFolder, items) {
  const byId = new Map((items || []).map((it) => [String(it.id), it]));
  const target = String(targetFolder || '').replace(/\\/g, '/');
  const toMove = [];
  let alreadyThere = 0;
  let readOnly = 0;
  for (const id of new Set((itemIds || []).map(String))) {
    const item = byId.get(id);
    if (!item) continue;
    if (item.source === 'gdrive' || item.readOnly) {
      readOnly += 1;
      continue;
    }
    if (artItemFolder(item) === target) {
      alreadyThere += 1;
      continue;
    }
    toMove.push(item);
  }
  return { toMove, alreadyThere, readOnly };
}

/**
 * @param {DataTransfer} dataTransfer
 * @returns {boolean}
 */
export function hasProjectArtItemsDrag(dataTransfer) {
  const types = dataTransfer?.types ? [...dataTransfer.types] : [];
  return types.includes(PROJECT_ART_ITEMS_DRAG_MIME);
}

/**
 * @param {DataTransfer} dataTransfer
 * @returns {string[]}
 */
export function readProjectArtItemIds(dataTransfer) {
  const raw = String(dataTransfer?.getData?.(PROJECT_ART_ITEMS_DRAG_MIME) || '').trim();
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed?.itemIds)) return [];
    return [...new Set(parsed.itemIds.map(String).filter(Boolean))];
  } catch {
    return [];
  }
}

/**
 * Local Project Art items only (Drive / read-only stay out of collections via drag).
 * @param {string[]} itemIds
 * @param {object[]} items
 * @returns {string[]}
 */
export function filterCollectionEligibleIds(itemIds, items) {
  const byId = new Map((items || []).map((it) => [String(it.id), it]));
  return [...new Set((itemIds || []).map(String).filter(Boolean))].filter((id) => {
    const item = byId.get(id);
    if (!item) return false;
    if (item.source === 'gdrive' || item.readOnly) return false;
    return true;
  });
}
