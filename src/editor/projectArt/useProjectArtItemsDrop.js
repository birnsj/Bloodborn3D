import { useCallback, useState } from 'react';
import { getProjectArtState } from './projectArtStore.js';
import {
  hasProjectArtItemsDrag,
  resolveDroppedProjectArtItems,
} from './projectArtDrag.js';

function listImageFiles(dataTransfer) {
  return [...(dataTransfer?.files || [])].filter((f) => (
    typeof f?.type === 'string' && f.type.startsWith('image/')
  ));
}

function hasImageFileDrag(dataTransfer) {
  if (!dataTransfer) return false;
  if (listImageFiles(dataTransfer).length) return true;
  const types = dataTransfer.types ? [...dataTransfer.types] : [];
  return types.includes('Files');
}

/**
 * HTML5 drop target for Project Art gallery tiles (local + Drive) and optional OS image files.
 * `onItems(items)` receives resolved library / Drive items; `onFiles(files)` gets OS image files.
 * @param {{
 *   onItems?: (items: object[]) => void | Promise<void>,
 *   onFiles?: (files: File[]) => void | Promise<void>,
 *   enabled?: boolean,
 *   notify?: (msg: string) => void,
 * }} opts
 */
export function useProjectArtItemsDrop({
  onItems,
  onFiles,
  enabled = true,
  notify,
} = {}) {
  const [isOver, setIsOver] = useState(false);
  const acceptFiles = typeof onFiles === 'function';
  const acceptItems = typeof onItems === 'function';

  const onDragOver = useCallback((event) => {
    if (!enabled) return;
    const art = acceptItems && hasProjectArtItemsDrag(event.dataTransfer);
    const files = acceptFiles && hasImageFileDrag(event.dataTransfer);
    if (!art && !files) return;
    event.preventDefault();
    event.stopPropagation();
    event.dataTransfer.dropEffect = 'copy';
    setIsOver(true);
  }, [acceptFiles, acceptItems, enabled]);

  const onDragLeave = useCallback((event) => {
    const next = event.relatedTarget;
    if (next && event.currentTarget.contains(next)) return;
    setIsOver(false);
  }, []);

  const onDrop = useCallback(async (event) => {
    if (!enabled) return;
    const artDrag = acceptItems && hasProjectArtItemsDrag(event.dataTransfer);
    const imageFiles = acceptFiles ? listImageFiles(event.dataTransfer) : [];
    if (!artDrag && !imageFiles.length) return;
    event.preventDefault();
    event.stopPropagation();
    setIsOver(false);

    try {
      if (artDrag) {
        const items = resolveDroppedProjectArtItems(event.dataTransfer, getProjectArtState());
        if (!items.length) {
          notify?.('Drop Project Art images here');
          return;
        }
        await onItems?.(items);
        return;
      }
      if (imageFiles.length) {
        await onFiles?.(imageFiles);
      }
    } catch (err) {
      notify?.(err?.message || String(err));
    }
  }, [acceptFiles, acceptItems, enabled, notify, onFiles, onItems]);

  return {
    isOver,
    dropProps: {
      onDragOver,
      onDragLeave,
      onDrop,
    },
  };
}
