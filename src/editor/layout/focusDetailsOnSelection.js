import { DOCK_PANELS, reopenPanel } from './dockLayout.js';

/**
 * Stable key for the current Level selection. Empty when nothing is selected,
 * so clearing a selection does not steal the World Settings tab.
 */
export function detailsFocusKey(selectedActorIds = [], selectedAssetId = null) {
  const actors = Array.isArray(selectedActorIds) ? selectedActorIds.filter(Boolean) : [];
  const asset = selectedAssetId || '';
  if (!actors.length && !asset) return '';
  return `actor:${actors.join(',')}|asset:${asset}`;
}

/** Show the Details dock tab, reopening it if the user had closed it. */
export function activateDetailsTab(api) {
  if (!api?.getPanel) return false;
  const existing = api.getPanel(DOCK_PANELS.details.id);
  if (existing) {
    existing.api?.setActive?.();
    return true;
  }
  reopenPanel(api, 'details');
  return Boolean(api.getPanel(DOCK_PANELS.details.id));
}
