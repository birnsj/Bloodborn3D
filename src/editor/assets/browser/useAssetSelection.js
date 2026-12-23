// Part of AssetBrowserProvider, grouped by concern. Called once from AssetBrowserContext.jsx.
import { useCallback, useRef, useState } from 'react';
import {
  applyListMultiSelect,
  listSelectModifiers,
} from '../../selection/listMultiSelect.js';

export function useAssetSelection() {
  const [selectedAssetIds, setSelectedAssetIds] = useState([]);
  const assetSelectionAnchorRef = useRef(null);

  const setAssetAnchor = useCallback((id) => {
    assetSelectionAnchorRef.current = id || null;
  }, []);

  // Primary selection = last selected id (Details / Materials / New Material).
  const selectedAssetId = selectedAssetIds.length
    ? selectedAssetIds[selectedAssetIds.length - 1]
    : null;

  /** Replace selection with a single asset (or clear). */
  const selectAsset = useCallback((id) => {
    if (!id) {
      setSelectedAssetIds([]);
      setAssetAnchor(null);
      return;
    }
    setSelectedAssetIds([id]);
    setAssetAnchor(id);
  }, [setAssetAnchor]);

  /** Shift / Ctrl / Alt multi-select within an ordered visible list. */
  const selectAssetInList = useCallback((id, orderedIds, event) => {
    if (!id) {
      setSelectedAssetIds([]);
      setAssetAnchor(null);
      return;
    }
    const mods = listSelectModifiers(event);
    setSelectedAssetIds((prev) => {
      const next = applyListMultiSelect({
        orderedIds: orderedIds || [],
        selectedIds: prev,
        anchorId: assetSelectionAnchorRef.current,
        targetId: id,
        ...mods,
      });
      setAssetAnchor(next.anchorId);
      return next.selectedIds;
    });
  }, [setAssetAnchor]);

  const clearSelection = useCallback(() => {
    setSelectedAssetIds([]);
    setAssetAnchor(null);
  }, [setAssetAnchor]);

  /** Deselect ids a filter has hidden, so a later move or drag cannot include them. */
  const retainSelection = useCallback((keep) => {
    setSelectedAssetIds((prev) => {
      const next = prev.filter(keep);
      return next.length === prev.length ? prev : next;
    });
  }, []);

  return {
    selectedAssetIds,
    selectedAssetId,
    selectAsset,
    selectAssetInList,
    clearSelection,
    retainSelection,
  };
}
