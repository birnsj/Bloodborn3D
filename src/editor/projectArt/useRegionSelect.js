/**
 * Select Region / Edit Region on a Project Art preview image (floating window and library detail).
 * The region is normalized (0..1 of the picture) and mirrored into the Asset Generation store.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  clearSelectedRegion,
  getAiAssetsUiState,
  setSelectedRegion,
} from '../aiAssets/aiAssetsUiStore.js';
import { regionWithMovedCorner } from './regionCorners.js';

const clamp01 = (n) => Math.min(1, Math.max(0, Number(n) || 0));

const rectFromPoints = (a, b) => ({
  x: Math.min(a.x, b.x),
  y: Math.min(a.y, b.y),
  width: Math.abs(a.x - b.x),
  height: Math.abs(a.y - b.y),
});

function storedRegionFor(itemId) {
  const stored = getAiAssetsUiState().selectedRegion;
  return stored && itemId && stored.itemId === itemId ? stored : null;
}

/** Where `object-fit: contain` puts the picture inside a box of the given size. */
function containedSize(img, boxW, boxH) {
  const scale = Math.min(boxW / img.naturalWidth, boxH / img.naturalHeight);
  return { w: img.naturalWidth * scale, h: img.naturalHeight * scale };
}

/**
 * @param {object} options
 * @param {object | null} options.item Project Art item shown
 * @param {boolean} [options.armRegion] start in Select Region when the item opens
 * @param {string | null} options.observeKey re-measure the image when this changes; null while there is no image
 * @param {boolean} [options.clearStoreWithoutRegion] the store follows this view: opening an item with no
 *   stored region, or Clear Region, drops the stored region even if it belongs to another item
 * @param {boolean} [options.stopPropagation] keep a region drag from reaching the surrounding window
 */
export function useRegionSelect({
  item,
  armRegion = false,
  observeKey,
  clearStoreWithoutRegion = false,
  stopPropagation = false,
}) {
  const [regionMode, setRegionMode] = useState(false);
  const [editMode, setEditMode] = useState(false);
  const [region, setRegionState] = useState(null);
  // Live rectangle while dragging (same normalized units).
  const [dragRegion, setDragRegion] = useState(null);
  const [imageLayout, setImageLayout] = useState(null);
  const imgRef = useRef(null);
  const dragStartRef = useRef(null);
  // Latest committed region, so a corner move can write the store outside a state updater.
  const regionRef = useRef(null);

  const setRegion = useCallback((next) => {
    regionRef.current = next;
    setRegionState(next);
  }, []);

  const itemId = item?.id;
  // Regions belong to one item: restore a stored region for this item (e.g. after switching
  // workspace tabs), otherwise clear. Adjusted during render so no frame shows the old item's.
  const restoreKey = `${itemId || ''}:${armRegion ? 1 : 0}`;
  const [restoredKey, setRestoredKey] = useState(null);
  if (restoredKey !== restoreKey) {
    setRestoredKey(restoreKey);
    setRegionMode(Boolean(armRegion));
    setEditMode(false);
    setDragRegion(null);
    setRegionState(storedRegionFor(itemId));
  }
  useEffect(() => {
    dragStartRef.current = null;
    regionRef.current = storedRegionFor(itemId);
    if (clearStoreWithoutRegion && !regionRef.current) clearSelectedRegion();
  }, [restoreKey, itemId, clearStoreWithoutRegion]);

  // Image content-box metrics for region overlays (avoid reading refs during render).
  const bumpLayout = useCallback(() => {
    const img = imgRef.current;
    if (!img?.naturalWidth || !img.clientWidth || !img.clientHeight) {
      setImageLayout(null);
      return;
    }
    const { w, h } = containedSize(img, img.clientWidth, img.clientHeight);
    setImageLayout({
      w,
      h,
      offX: img.offsetLeft + (img.clientWidth - w) / 2,
      offY: img.offsetTop + (img.clientHeight - h) / 2,
    });
  }, []);

  useEffect(() => {
    const img = imgRef.current;
    if (!observeKey || !img || typeof ResizeObserver === 'undefined') return undefined;
    bumpLayout();
    const observer = new ResizeObserver(bumpLayout);
    observer.observe(img);
    return () => observer.disconnect();
  }, [observeKey, bumpLayout]);

  // Pointer position as normalized coords of the image content box (contain letterboxes it).
  const pointToNormalized = useCallback((event) => {
    const img = imgRef.current;
    if (!img || !img.naturalWidth || !img.naturalHeight) return null;
    const rect = img.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    const { w, h } = containedSize(img, rect.width, rect.height);
    return {
      x: clamp01((event.clientX - rect.left - (rect.width - w) / 2) / w),
      y: clamp01((event.clientY - rect.top - (rect.height - h) / 2) / h),
    };
  }, []);

  const onPointerDown = useCallback((event) => {
    if (!regionMode || event.button !== 0) return;
    const point = pointToNormalized(event);
    if (!point) return;
    event.preventDefault();
    if (stopPropagation) event.stopPropagation();
    dragStartRef.current = point;
    setDragRegion({ ...point, width: 0, height: 0 });
    event.currentTarget.setPointerCapture?.(event.pointerId);
  }, [regionMode, stopPropagation, pointToNormalized]);

  const onPointerMove = useCallback((event) => {
    const start = dragStartRef.current;
    if (!start) return;
    const point = pointToNormalized(event);
    if (point) setDragRegion(rectFromPoints(start, point));
  }, [pointToNormalized]);

  const onPointerUp = useCallback((event) => {
    const start = dragStartRef.current;
    if (!start) return;
    dragStartRef.current = null;
    try {
      event.currentTarget.releasePointerCapture?.(event.pointerId);
    } catch {
      /* ignore */
    }
    const point = pointToNormalized(event);
    setDragRegion(null);
    if (!point || !item) return;
    const rect = rectFromPoints(start, point);
    // Ignore accidental clicks; keep the previous region.
    if (rect.width < 0.01 || rect.height < 0.01) return;
    const img = imgRef.current;
    const committed = {
      itemId: item.id,
      relativePath: item.relativePath,
      title: item.title,
      ...rect,
      naturalWidth: img?.naturalWidth || 0,
      naturalHeight: img?.naturalHeight || 0,
    };
    setRegion(committed);
    setSelectedRegion(committed);
    setRegionMode(false);
    setEditMode(false);
  }, [pointToNormalized, item, setRegion]);

  const onCornerMove = useCallback((index, event) => {
    const point = pointToNormalized(event);
    const prev = regionRef.current;
    if (!point || !prev) return;
    const next = regionWithMovedCorner(prev, index, point);
    if (next === prev) return;
    setRegion(next);
    setSelectedRegion(next);
  }, [pointToNormalized, setRegion]);

  const clearRegion = useCallback(() => {
    setRegion(null);
    setDragRegion(null);
    setEditMode(false);
    dragStartRef.current = null;
    const stored = getAiAssetsUiState().selectedRegion;
    if (clearStoreWithoutRegion || !stored || stored.itemId === itemId) clearSelectedRegion();
  }, [itemId, clearStoreWithoutRegion, setRegion]);

  return {
    imgRef,
    region,
    dragRegion,
    regionMode,
    setRegionMode,
    editMode,
    setEditMode,
    imageLayout,
    bumpLayout,
    stageHandlers: {
      onPointerDown,
      onPointerMove,
      onPointerUp,
      onPointerCancel: onPointerUp,
    },
    onCornerMove,
    clearRegion,
  };
}
