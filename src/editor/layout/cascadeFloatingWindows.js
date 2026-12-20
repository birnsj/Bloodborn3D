/**
 * Window → Cascade: stack the open floating dock windows so each title bar stays visible.
 *
 * Uses the same 28 px step as a newly opened asset-editor float. Size is kept.
 * Minimized and maximized floats restore to their normal frame first.
 */

import { ASSET_EDITOR_FLOAT_CASCADE_STEP, bringFloatingPanelToFront, floatingPanelOverlay } from './dockLayout.js';
import { restoreFloatingOverlayFrame } from './floatingTitlebarClose.js';

export const FLOAT_CASCADE_ORIGIN = 24;
export const FLOAT_CASCADE_STEP = ASSET_EDITOR_FLOAT_CASCADE_STEP;
const CASCADE_MARGIN = 8;
const TITLEBAR_H = 26;

function floatingGroupsOf(api) {
  const listed = api?.floatingGroups || api?.component?.floatingGroups;
  return Array.isArray(listed) ? listed : [];
}

function overlayOf(entry) {
  return entry?.overlay?.element
    || entry?.overlay
    || floatingPanelOverlay(entry?.group?.activePanel || entry?.group?.panels?.[0])
    || null;
}

function panelOf(entry) {
  return entry?.group?.activePanel || entry?.group?.panels?.[0] || null;
}

function stackOrder(overlay) {
  const z = Number.parseFloat(overlay?.style?.zIndex);
  if (Number.isFinite(z)) return z;
  const parent = overlay?.parentElement;
  if (!parent?.children) return 0;
  return [...parent.children].indexOf(overlay);
}

function fallbackEntries(api) {
  const seen = new Set();
  const entries = [];
  for (const group of api?.groups || []) {
    if (group?.api?.location?.type !== 'floating') continue;
    const panel = group.activePanel || group.panels?.[0];
    const overlay = floatingPanelOverlay(panel);
    if (!overlay || seen.has(overlay)) continue;
    seen.add(overlay);
    entries.push({ group, overlay, panel });
  }
  return entries;
}

function collectFloatingEntries(api) {
  const fromService = floatingGroupsOf(api).map((floating) => ({
    group: floating.group,
    overlay: overlayOf(floating),
    panel: panelOf(floating),
    position: typeof floating.position === 'function' ? floating.position.bind(floating) : null,
  })).filter((entry) => entry.overlay);
  if (fromService.length) return fromService;
  return fallbackEntries(api);
}

function hostSize(overlay) {
  const host = overlay?.closest?.('.dv-floating-overlay-host') || overlay?.parentElement;
  return {
    width: Number(host?.clientWidth) || 0,
    height: Number(host?.clientHeight) || 0,
  };
}

function overlaySize(overlay) {
  return {
    width: overlay?.offsetWidth || Number.parseFloat(overlay?.style?.width) || 360,
    height: overlay?.offsetHeight || Number.parseFloat(overlay?.style?.height) || 240,
  };
}

/** Next cascade slot. Wraps to the origin when the stack would leave the host. */
export function cascadeSlot(index, _size, host, {
  origin = FLOAT_CASCADE_ORIGIN,
  step = FLOAT_CASCADE_STEP,
} = {}) {
  let left = origin;
  let top = origin;
  for (let i = 0; i < index; i += 1) {
    const nextLeft = left + step;
    const nextTop = top + step;
    // Offset title bars even when a window is almost as large as the host.
    const overflowX = host?.width > 0 && nextLeft + TITLEBAR_H > host.width - CASCADE_MARGIN;
    const overflowY = host?.height > 0 && nextTop + TITLEBAR_H > host.height - CASCADE_MARGIN;
    if (overflowX || overflowY) {
      left = origin;
      top = origin;
    } else {
      left = nextLeft;
      top = nextTop;
    }
  }
  return { left, top };
}

function placeOverlay(entry, left, top) {
  if (typeof entry.position === 'function') {
    entry.position({ top, left });
    return;
  }
  const overlay = entry.overlay;
  if (!overlay?.style) return;
  overlay.style.left = `${left}px`;
  overlay.style.top = `${top}px`;
  overlay.style.right = 'auto';
  overlay.style.bottom = 'auto';
}

/**
 * Cascade every floating group on this dock.
 * @returns {number} how many windows were moved
 */
export function cascadeFloatingWindows(api) {
  if (!api) return 0;
  const entries = collectFloatingEntries(api);
  if (!entries.length) return 0;

  entries.sort((a, b) => stackOrder(a.overlay) - stackOrder(b.overlay));

  for (const entry of entries) {
    restoreFloatingOverlayFrame(api, entry.overlay);
  }

  const host = hostSize(entries[0].overlay);
  entries.forEach((entry, index) => {
    const slot = cascadeSlot(index, overlaySize(entry.overlay), host);
    placeOverlay(entry, slot.left, slot.top);
    if (entry.panel) bringFloatingPanelToFront(entry.panel);
  });
  return entries.length;
}
