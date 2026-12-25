/**
 * Dropping a Project Art image anywhere in the Level Editor opens the existing floating preview.
 * Folder and collection targets on the Project Art rail still organize files.
 */
import {
  hasProjectArtItemsDrag,
  listArtItemsForFolderDrop,
  readProjectArtItemIds,
} from '../projectArt/projectArtDrag.js';
import { openProjectArtFloat } from '../projectArt/projectArtFloatStore.js';
import { getProjectArtState } from '../projectArt/projectArtStore.js';

/** Tree rows, collection buttons, and the New Collection drop target keep organize drops. */
const ORGANIZE_DROP_SELECTOR = [
  '.bb-project-art__tree-row',
  '.bb-project-art__collection',
  '.bb-project-art__collection-new',
].join(', ');

/**
 * @param {EventTarget|null|undefined} target
 * @returns {boolean}
 */
export function isLevelProjectArtOrganizeDropTarget(target) {
  return Boolean(target?.closest?.(ORGANIZE_DROP_SELECTOR));
}

/**
 * @param {{ dataTransfer?: DataTransfer|null, target?: EventTarget|null }} event
 * @returns {boolean}
 */
export function shouldPreviewProjectArtDrop(event) {
  if (!hasProjectArtItemsDrag(event?.dataTransfer)) return false;
  return !isLevelProjectArtOrganizeDropTarget(event?.target);
}

/**
 * @param {string[]} itemIds
 * @param {object[]} [items]
 * @returns {object|null}
 */
export function firstProjectArtItemForPreview(itemIds, items) {
  const byId = new Map((items || []).map((item) => [String(item.id), item]));
  for (const id of itemIds || []) {
    const item = byId.get(String(id));
    if (item) return item;
  }
  return null;
}

/**
 * Open the floating preview for the first dropped Project Art item.
 * @param {DataTransfer} dataTransfer
 * @param {object[]} [items]
 * @param {{ clientX?: number, clientY?: number }} [drop]
 * @returns {object|null}
 */
export function openProjectArtFloatFromDrop(dataTransfer, items, drop = {}) {
  const ids = readProjectArtItemIds(dataTransfer);
  const source = items || listArtItemsForFolderDrop(getProjectArtState());
  const item = firstProjectArtItemForPreview(ids, source);
  if (!item) return null;
  openProjectArtFloat(item, {
    clientX: drop.clientX,
    clientY: drop.clientY,
  });
  return item;
}

/**
 * Capture-phase drag handlers on the Level Editor dock host.
 * @param {HTMLElement|null|undefined} host
 * @param {{ getItems?: () => object[] }} [options]
 * @returns {() => void}
 */
export function installLevelProjectArtPreviewDrop(host, options = {}) {
  if (!host || typeof host.addEventListener !== 'function') {
    return () => {};
  }

  const getItems = options.getItems
    || (() => listArtItemsForFolderDrop(getProjectArtState()));

  const onDragOver = (event) => {
    if (!shouldPreviewProjectArtDrop(event)) return;
    event.preventDefault();
    if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy';
  };

  const onDrop = (event) => {
    if (!shouldPreviewProjectArtDrop(event)) return;
    event.preventDefault();
    event.stopPropagation();
    openProjectArtFloatFromDrop(event.dataTransfer, getItems(), {
      clientX: event.clientX,
      clientY: event.clientY,
    });
  };

  host.addEventListener('dragover', onDragOver, true);
  host.addEventListener('drop', onDrop, true);
  return () => {
    host.removeEventListener('dragover', onDragOver, true);
    host.removeEventListener('drop', onDrop, true);
  };
}
