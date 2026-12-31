/**
 * Open menus stay inside the window and keep the mouse wheel.
 * Menus inside the scaled editor shell measure screen pixels and write layout pixels.
 */

import { readUiScale } from './uiScale.js';

const PAD = 8;
const MIN_HEIGHT = 96;

export function openMenuMaxHeight(menu, { pad = PAD, minHeight = MIN_HEIGHT } = {}) {
  if (!menu || typeof window === 'undefined') return null;
  const scale = readUiScale(menu) || 1;
  const rect = menu.getBoundingClientRect();
  const viewH = window.innerHeight || 0;
  const top = Math.max(rect.top, pad);
  const visual = Math.min(viewH - pad * 2, Math.max(minHeight * scale, viewH - top - pad));
  return Math.max(minHeight, Math.floor(visual / scale));
}

export function fitOpenMenu(menu, options) {
  const maxHeight = openMenuMaxHeight(menu, options);
  if (maxHeight == null || !menu) return null;
  const current = Number.parseFloat(menu.style.maxHeight);
  const next = Number.isFinite(current) && current > 0 ? Math.min(current, maxHeight) : maxHeight;
  menu.style.maxHeight = `${next}px`;
  return next;
}

export function scrollOpenMenuSelection(menu) {
  const selected = menu?.querySelector?.(
    '[aria-selected="true"], [aria-checked="true"], .is-selected',
  );
  selected?.scrollIntoView?.({ block: 'nearest' });
}

export function placeOpenMenuFlyout(flyout, row, host, side = 'right') {
  if (!flyout || !row) return;
  const fixed = !host || host === flyout.ownerDocument?.body;
  const scale = fixed ? 1 : (readUiScale(host) || 1);
  const rowRect = row.getBoundingClientRect();
  const hostRect = fixed
    ? { top: 0, left: 0, right: window.innerWidth || 0 }
    : host.getBoundingClientRect();
  let top = (rowRect.top - hostRect.top) / scale - 4;
  flyout.style.position = fixed ? 'fixed' : 'absolute';
  flyout.style.top = `${top}px`;
  if (fixed) {
    flyout.style.zIndex = flyout.classList?.contains('bb-ctx-menu') ? '12001' : '1100';
  }
  if (side === 'left') {
    flyout.style.left = 'auto';
    flyout.style.right = `${(hostRect.right - rowRect.left) / scale - 6}px`;
  } else {
    flyout.style.right = 'auto';
    flyout.style.left = `${(rowRect.right - hostRect.left) / scale - 6}px`;
  }
  fitOpenMenu(flyout);
  const flyRect = flyout.getBoundingClientRect();
  const pad = PAD;
  let shift = 0;
  if (flyRect.bottom > window.innerHeight - pad) {
    shift = flyRect.bottom - (window.innerHeight - pad);
  }
  if (flyRect.top - shift < pad) shift = flyRect.top - pad;
  if (shift) {
    top -= shift / scale;
    flyout.style.top = `${top}px`;
    fitOpenMenu(flyout);
  }
}

export function isOpenMenuEventTarget(target) {
  const el = target?.nodeType === 1 ? target : target?.parentElement;
  return Boolean(el?.closest?.('[role="menu"], [role="listbox"]'));
}
