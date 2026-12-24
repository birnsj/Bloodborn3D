import { getAncestors, wouldCreateCycle } from '../core/hierarchy.js';
import { buildOutlinerDisplayRoots } from '../core/outlinerLayout.js';

export function isOutlinerFolder(actor) {
  return Boolean(actor?.getComponent?.('Cell'));
}

/**
 * Selected actors whose parent is not also selected.
 * Moving a folder must not also reparent the children that came along with it.
 */
export function selectionMoveRootIds(actorIds, world) {
  const selected = new Set(actorIds || []);
  return [...selected].filter((id) => {
    const actor = world?.getActor?.(id);
    if (!actor) return false;
    return !actor.parentId || !selected.has(actor.parentId);
  });
}

export function outlinerFolderPath(folder, world) {
  if (!folder) return '';
  const names = [folder.name || folder.id];
  for (const ancestor of getAncestors(folder, world)) {
    if (isOutlinerFolder(ancestor)) names.unshift(ancestor.name || ancestor.id);
  }
  return names.join(' / ');
}

/** Folder that contains the actor, or the actor itself when it is a folder. */
export function outlinerFolderToReveal(actor, world) {
  if (!actor || !world) return null;
  if (isOutlinerFolder(actor)) return actor.id;
  let current = actor.parentId ? world.getActor(actor.parentId) : null;
  const seen = new Set();
  while (current && !seen.has(current.id)) {
    seen.add(current.id);
    if (isOutlinerFolder(current)) return current.id;
    current = current.parentId ? world.getActor(current.parentId) : null;
  }
  return null;
}

export function outlinerCategoryIdForRoot(world, rootId) {
  if (!world || !rootId) return null;
  const { nodes } = buildOutlinerDisplayRoots(world, world.outliner);
  for (const node of nodes) {
    if (node.kind === 'category' && node.children?.some((actor) => actor.id === rootId)) {
      return node.id;
    }
  }
  return null;
}

/**
 * Folders the current move roots can enter.
 * A folder is omitted when parenting any root under it would cycle.
 * It is disabled when every root is already inside it.
 */
export function outlinerFolderMoveTargets(world, movingRootIds) {
  const roots = (movingRootIds || []).filter((id) => world?.getActor?.(id));
  const folders = (world?.actors || []).filter((actor) => isOutlinerFolder(actor));
  return folders
    .filter((folder) => roots.every((id) => !wouldCreateCycle(id, folder.id, world)))
    .map((folder) => ({
      id: folder.id,
      label: outlinerFolderPath(folder, world),
      disabled: roots.length > 0 && roots.every((id) => world.getActor(id)?.parentId === folder.id),
    }))
    .sort((a, b) => a.label.localeCompare(b.label));
}

/**
 * Reparent only the move roots, then restore the selection the menu was opened with.
 * reparentSelected reads the live selection, so the roots are selected first.
 */
export function moveSelectionRootsTo(rootIds, folderId, {
  selectActors,
  reparentSelected,
  restoreIds,
} = {}) {
  if (!rootIds?.length || typeof selectActors !== 'function' || typeof reparentSelected !== 'function') {
    return;
  }
  selectActors(rootIds);
  reparentSelected(folderId || null);
  if (restoreIds) selectActors(restoreIds);
}

export function buildFolderMoveMenuItems({
  world,
  rootIds,
  selectActors,
  reparentSelected,
  restoreIds,
} = {}) {
  const roots = rootIds || [];
  const targets = outlinerFolderMoveTargets(world, roots);
  const atRoot = roots.length > 0 && roots.every((id) => !world?.getActor?.(id)?.parentId);
  const submenu = [
    {
      id: 'move-folder-root',
      label: 'Level root',
      disabled: roots.length === 0 || atRoot,
      onSelect: () => moveSelectionRootsTo(roots, null, { selectActors, reparentSelected, restoreIds }),
    },
    ...(targets.length ? [{ id: 'sep-move-folders', separator: true }] : []),
    ...targets.map((target) => ({
      id: `move-folder-${target.id}`,
      label: target.label,
      disabled: target.disabled,
      onSelect: () => moveSelectionRootsTo(roots, target.id, { selectActors, reparentSelected, restoreIds }),
    })),
  ];
  if (!targets.length) {
    submenu.push({
      id: 'move-folder-none',
      label: 'No folders',
      disabled: true,
    });
  }
  return {
    id: 'move-to-folder',
    label: 'Move to Folder',
    disabled: roots.length === 0,
    submenu,
  };
}
