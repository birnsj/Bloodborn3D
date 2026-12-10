/** HTML5 drag payload for Project Art gallery → Collections / folders. */
export const PROJECT_ART_ITEMS_DRAG_MIME = 'application/x-bloodbound-project-art-items';

/**
 * Marker set when the drag includes Google Drive items. Folder drops copy those into Project Art;
 * collections still refuse them. Readable during dragover (unlike the JSON payload).
 */
export const PROJECT_ART_GDRIVE_DRAG_MIME = 'application/x-bloodbound-project-art-gdrive';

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
 * @param {object|null|undefined} item
 * @returns {boolean}
 */
export function isDriveArtItem(item) {
  return Boolean(item && (item.source === 'gdrive' || item.readOnly));
}

/**
 * Local library items plus the Drive browse cache — needed so folder drops can resolve Drive ids.
 * @param {{ library?: { items?: object[] }, externalItemsById?: Record<string, object> }} store
 * @returns {object[]}
 */
export function listArtItemsForFolderDrop(store) {
  const byId = new Map();
  for (const item of store?.library?.items || []) {
    if (item?.id) byId.set(String(item.id), item);
  }
  for (const item of Object.values(store?.externalItemsById || {})) {
    if (item?.id) byId.set(String(item.id), item);
  }
  return [...byId.values()];
}

/**
 * @param {DataTransfer} dataTransfer
 * @param {string[]} itemIds
 * @param {{ includesDrive?: boolean }} [options]
 */
export function setProjectArtItemsDragData(dataTransfer, itemIds, options = {}) {
  const ids = [...new Set((itemIds || []).map(String).filter(Boolean))];
  const payload = JSON.stringify({ itemIds: ids });
  dataTransfer.setData(PROJECT_ART_ITEMS_DRAG_MIME, payload);
  dataTransfer.setData('text/plain', ids.join(','));
  if (options.includesDrive) {
    dataTransfer.setData(PROJECT_ART_GDRIVE_DRAG_MIME, '1');
  }
  // Collections copy (local only); folder rows move local files or copy Drive into Project Art.
  dataTransfer.effectAllowed = 'copyMove';
}

/** Folder an item lives in ('' = the Project Art root). */
export function artItemFolder(item) {
  const rel = String(item?.relativePath || '').replace(/\\/g, '/');
  const slash = rel.lastIndexOf('/');
  return slash < 0 ? '' : rel.slice(0, slash);
}

/**
 * Split dropped items into local moves vs Drive copies into `targetFolder`.
 * Mirrors planAssetFolderMove for the Content Browser; Drive images are copied (not moved).
 * @param {string[]} itemIds
 * @param {string} targetFolder '' = root
 * @param {object[]} items library + Drive cache items
 * @returns {{ toMove: object[], toCopy: object[], alreadyThere: number, missing: number }}
 */
export function planArtFolderMove(itemIds, targetFolder, items) {
  const byId = new Map((items || []).map((it) => [String(it.id), it]));
  const target = String(targetFolder || '').replace(/\\/g, '/');
  const toMove = [];
  const toCopy = [];
  let alreadyThere = 0;
  let missing = 0;
  for (const id of new Set((itemIds || []).map(String))) {
    const item = byId.get(id);
    if (!item) {
      missing += 1;
      continue;
    }
    if (isDriveArtItem(item)) {
      if (item.driveFileId) toCopy.push(item);
      else missing += 1;
      continue;
    }
    if (artItemFolder(item) === target) {
      alreadyThere += 1;
      continue;
    }
    toMove.push(item);
  }
  return { toMove, toCopy, alreadyThere, missing, readOnly: toCopy.length };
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
 * @returns {boolean}
 */
export function hasProjectArtDriveDrag(dataTransfer) {
  const types = dataTransfer?.types ? [...dataTransfer.types] : [];
  return types.includes(PROJECT_ART_GDRIVE_DRAG_MIME);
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
    if (!item || isDriveArtItem(item)) return false;
    return true;
  });
}

/**
 * Resolve a Project Art gallery drag to library / Drive items (order preserved).
 * @param {DataTransfer} dataTransfer
 * @param {{ library?: { items?: object[] }, externalItemsById?: Record<string, object> }} store
 * @returns {object[]}
 */
export function resolveDroppedProjectArtItems(dataTransfer, store) {
  const ids = readProjectArtItemIds(dataTransfer);
  if (!ids.length) return [];
  const byId = new Map(
    listArtItemsForFolderDrop(store).map((item) => [String(item.id), item]),
  );
  return ids.map((id) => byId.get(String(id))).filter(Boolean);
}
