import { useCallback, useState } from 'react';
import { getProjectArtState } from './projectArtStore.js';
import {
  hasProjectArtItemsDrag,
  resolveDroppedProjectArtItems,
} from './projectArtDrag.js';

/**
 * HTML5 drop target for Project Art gallery tiles (local + Drive).
 * `onItems(items)` receives resolved library / Drive items; caller pins or stages them.
 * @param {{
 *   onItems: (items: object[]) => void | Promise<void>,
 *   enabled?: boolean,
 *   notify?: (msg: string) => void,
 * }} opts
 */
export function useProjectArtItemsDrop({ onItems, enabled = true, notify } = {}) {
  const [isOver, setIsOver] = useState(false);

  const onDragOver = useCallback((event) => {
    if (!enabled || !hasProjectArtItemsDrag(event.dataTransfer)) return;
    event.preventDefault();
    event.stopPropagation();
    event.dataTransfer.dropEffect = 'copy';
    setIsOver(true);
  }, [enabled]);

  const onDragLeave = useCallback((event) => {
    const next = event.relatedTarget;
    if (next && event.currentTarget.contains(next)) return;
    setIsOver(false);
  }, []);

  const onDrop = useCallback(async (event) => {
    if (!enabled || !hasProjectArtItemsDrag(event.dataTransfer)) return;
    event.preventDefault();
    event.stopPropagation();
    setIsOver(false);
    const items = resolveDroppedProjectArtItems(event.dataTransfer, getProjectArtState());
    if (!items.length) {
      notify?.('Drop Project Art images here');
      return;
    }
    try {
      await onItems?.(items);
    } catch (err) {
      notify?.(err?.message || String(err));
    }
  }, [enabled, notify, onItems]);

  return {
    isOver,
    dropProps: {
      onDragOver,
      onDragLeave,
      onDrop,
    },
  };
}
