/**
 * Right-click menu on a Project Art preview image.
 * Select Region, Edit Region, and an in-progress region drag keep the menu closed.
 */

export function projectArtRegionToolActive({
  regionMode = false,
  editMode = false,
  drawing = false,
} = {}) {
  return Boolean(regionMode || editMode || drawing);
}

/**
 * @returns {boolean} whether the custom image menu opened
 */
export function openProjectArtPreviewImageMenu(event, {
  regionToolActive = false,
  openFromEvent = null,
  items = null,
} = {}) {
  if (!event) return false;
  if (event.target?.closest?.('button, input, select, textarea, a')) {
    return false;
  }
  if (regionToolActive || typeof openFromEvent !== 'function' || !Array.isArray(items) || !items.length) {
    event.preventDefault?.();
    event.stopPropagation?.();
    return false;
  }
  openFromEvent(event, items);
  return true;
}
