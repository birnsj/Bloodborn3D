import { getDescendants } from '../core/hierarchy.js';

/**
 * Actor ids for an Outliner folder hierarchy.
 * Descendants first; folder last so it remains the selection primary.
 * @param {{ id: string }} folder
 * @param {object} world
 * @returns {string[]}
 */
export function folderHierarchyIds(folder, world) {
  if (!folder?.id || !world) return folder?.id ? [folder.id] : [];
  return [
    ...getDescendants(folder.id, world).map((a) => a.id),
    folder.id,
  ];
}

/**
 * Context-menu label for clearing parentId.
 * Folder parents use “Remove from Folder”; other parents stay “Unparent”.
 * @param {{ parentId?: string|null }} actor
 * @param {object} world
 * @returns {string}
 */
export function unparentMenuLabel(actor, world) {
  const parent = actor?.parentId ? world?.getActor?.(actor.parentId) : null;
  if (parent?.getComponent?.('Cell')) return 'Remove from Folder';
  return 'Unparent';
}
