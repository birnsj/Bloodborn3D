import { useCallback, useState } from 'react';
import { projectArtMove } from './projectArtStore.js';
import {
  hasProjectArtItemsDrag,
  planArtFolderMove,
  readProjectArtItemIds,
} from './projectArtDrag.js';

/**
 * Gallery images dropped on a Project Art folder row move into that folder. Same rule as dropping an
 * Asset Viewer tile on a Content Browser folder: the file moves on disk (same op as the right-click
 * "Move to Folder") and we stay in the folder being viewed.
 * @param {{ items: object[], notify: (msg: string) => void, setStatus: (msg: string) => void }} deps
 */
export function useProjectArtFolderDrop({ items, notify, setStatus }) {
  // Folder path ('' = root) under an image drag, so the tree row can show where it will land.
  const [folderDropTarget, setFolderDropTarget] = useState(null);

  const onFolderDragOver = useCallback((event, folderPath) => {
    if (!hasProjectArtItemsDrag(event.dataTransfer)) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
    setFolderDropTarget((cur) => (cur === folderPath ? cur : folderPath));
  }, []);

  const onFolderDragLeave = useCallback((event, folderPath) => {
    const next = event.relatedTarget;
    if (next && event.currentTarget.contains(next)) return;
    setFolderDropTarget((cur) => (cur === folderPath ? null : cur));
  }, []);

  const onDropOnFolder = useCallback(async (event, folderPath) => {
    event.preventDefault();
    setFolderDropTarget(null);
    const ids = readProjectArtItemIds(event.dataTransfer);
    if (!ids.length) return;
    const { toMove, alreadyThere, readOnly } = planArtFolderMove(ids, folderPath, items || []);
    const label = folderPath || 'Project Art';
    if (!toMove.length) {
      if (readOnly) notify('Google Drive libraries are read-only — Copy to Project Art Library first');
      else if (alreadyThere) setStatus(`Already in ${label}`);
      return;
    }
    let moved = 0;
    const failures = [];
    for (const item of toMove) {
      try {
        await projectArtMove({ from: item.relativePath, toDir: folderPath });
        moved += 1;
      } catch (err) {
        failures.push(`${item.title || item.id}: ${err.message || 'could not move'}`);
      }
    }
    if (moved) {
      setStatus(moved > 1
        ? `Moved ${moved} images to ${label}`
        : `Moved ${toMove[0].title || 'image'} to ${label}`);
    }
    if (failures.length) {
      notify(`${failures.length} image${failures.length === 1 ? '' : 's'} not moved. ${failures[0]}`);
    }
  }, [items, notify, setStatus]);

  return {
    clear: () => setFolderDropTarget(null),
    // Spread onto <FolderTree>.
    treeProps: {
      dropTarget: folderDropTarget,
      onItemsDragOver: onFolderDragOver,
      onItemsDragLeave: onFolderDragLeave,
      onItemsDrop: onDropOnFolder,
    },
  };
}
