import { useCallback, useState } from 'react';
import {
  copyExternalItemToProjectArt,
  projectArtMove,
} from './projectArtStore.js';
import {
  hasProjectArtDriveDrag,
  hasProjectArtItemsDrag,
  planArtFolderMove,
  readProjectArtItemIds,
} from './projectArtDrag.js';

/**
 * Gallery images dropped on a Project Art folder (tree row or gallery folder tile):
 * - Local images move on disk (same as RMB Move to Folder).
 * - Google Drive images copy into that Project Art folder.
 * Stay in the folder being viewed.
 * @param {{ items: object[], notify: (msg: string) => void, setStatus: (msg: string) => void }} deps
 */
export function useProjectArtFolderDrop({ items, notify, setStatus }) {
  // Folder path ('' = root) under an image drag, so the tree / tile can show where it will land.
  const [folderDropTarget, setFolderDropTarget] = useState(null);

  const onFolderDragOver = useCallback((event, folderPath) => {
    if (!hasProjectArtItemsDrag(event.dataTransfer)) return;
    event.preventDefault();
    event.stopPropagation();
    // Drive → copy into Project Art; local → move. Mixed drags prefer copy so the cursor matches Drive.
    event.dataTransfer.dropEffect = hasProjectArtDriveDrag(event.dataTransfer) ? 'copy' : 'move';
    setFolderDropTarget((cur) => (cur === folderPath ? cur : folderPath));
  }, []);

  const onFolderDragLeave = useCallback((event, folderPath) => {
    const next = event.relatedTarget;
    if (next && event.currentTarget.contains(next)) return;
    setFolderDropTarget((cur) => (cur === folderPath ? null : cur));
  }, []);

  const onDropOnFolder = useCallback(async (event, folderPath) => {
    event.preventDefault();
    event.stopPropagation();
    setFolderDropTarget(null);
    const ids = readProjectArtItemIds(event.dataTransfer);
    if (!ids.length) return;
    const {
      toMove,
      toCopy,
      alreadyThere,
    } = planArtFolderMove(ids, folderPath, items || []);
    const label = folderPath || 'Project Art';
    if (!toMove.length && !toCopy.length) {
      if (alreadyThere) setStatus(`Already in ${label}`);
      return;
    }

    let moved = 0;
    let copied = 0;
    const failures = [];

    for (const item of toMove) {
      try {
        await projectArtMove({ from: item.relativePath, toDir: folderPath });
        moved += 1;
      } catch (err) {
        failures.push(`${item.title || item.id}: ${err.message || 'could not move'}`);
      }
    }

    for (const item of toCopy) {
      try {
        await copyExternalItemToProjectArt(item, folderPath);
        copied += 1;
      } catch (err) {
        failures.push(`${item.title || item.id}: ${err.message || 'could not copy'}`);
      }
    }

    const parts = [];
    if (moved) {
      parts.push(moved > 1
        ? `Moved ${moved} images to ${label}`
        : `Moved ${toMove[0].title || 'image'} to ${label}`);
    }
    if (copied) {
      parts.push(copied > 1
        ? `Copied ${copied} Drive images into ${label}`
        : `Copied ${toCopy[0].title || 'Drive image'} into ${label}`);
    }
    if (parts.length) setStatus(parts.join(' · '));
    if (failures.length) {
      notify(`${failures.length} image${failures.length === 1 ? '' : 's'} not placed. ${failures[0]}`);
    }
  }, [items, notify, setStatus]);

  return {
    clear: () => setFolderDropTarget(null),
    dropTarget: folderDropTarget,
    onFolderDragOver,
    onFolderDragLeave,
    onDropOnFolder,
    // Spread onto <FolderTree>.
    treeProps: {
      dropTarget: folderDropTarget,
      onItemsDragOver: onFolderDragOver,
      onItemsDragLeave: onFolderDragLeave,
      onItemsDrop: onDropOnFolder,
    },
  };
}
