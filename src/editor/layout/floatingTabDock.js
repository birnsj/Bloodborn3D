/**
 * Floating docking tabs: drag the tab, the window moves with the pointer,
 * and a drop on a dock target tabs or splits the panel into the layout.
 *
 * Dockview's floating tab is an HTML5 drag source. That gesture redocks, but
 * the window stays put, and the only move handle is the empty stretch of the
 * tab bar. Drop math also mixes screen pointer offsets with layout sizes, so
 * at a UI scale other than 100% the hit zones sit off the panel they belong to.
 *
 * This module takes over pointer drags that start on a floating tab. Docked
 * tabs keep Dockview's own drag (reorder and tear-off). Drop tests use the
 * target's on-screen rectangle, so they stay aligned while `.bb-app` is scaled.
 *
 * A floating window is not a dock target. Drops look through floating windows
 * to the docked layout behind them.
 */

import {
  forceFloatingOverlayLeftTop,
  readFloatingOverlayOrigin,
} from './floatingDragGrab.js';
import { readUiScale } from '../../ui/uiScale.js';

export const FLOAT_TAB_DRAG_THRESHOLD_PX = 4;
export const DOCK_EDGE_PERCENT = 20;
export const TAB_INSERT_PERCENT = 50;

const OVERLAY_SELECTOR = '.dv-resize-container';
const TAB_SELECTOR = '.dv-tab';
const PREVIEW_CLASS = 'bb-float-dock-preview';
const DRAG_BODY_CLASS = 'bb-float-tab-dragging';
const THROUGH_BODY_CLASS = 'bb-dock-drag-through';

/** @type {Map<object, { persist?: Function, onDragStart?: Function, onDragEnd?: Function }>} */
const liveApis = new Map();

let installCount = 0;
/** @type {null | {
 *   tab: HTMLElement,
 *   overlay: HTMLElement,
 *   panelId: string,
 *   pointerId: number,
 *   startX: number,
 *   startY: number,
 *   startLeft: number,
 *   startTop: number,
 *   scale: number,
 *   started: boolean,
 *   drop: object | null,
 * }} */
let drag = null;
let suppressClick = false;
/** @type {HTMLElement | null} */
let previewEl = null;

function asElement(node) {
  if (!node) return null;
  if (node.nodeType === 1) return node;
  return node.parentElement || null;
}

function zonesInclude(zones, name) {
  if (!zones) return false;
  if (typeof zones.has === 'function') return zones.has(name);
  if (Array.isArray(zones)) return zones.includes(name);
  return false;
}

/**
 * Drop side for a pointer inside `rect` (screen pixels).
 * Tab strips pass left/right only and split at the midpoint.
 * Panel bodies use the outer 20% as edges and the rest as center.
 */
export function dropPositionInRect(rect, clientX, clientY, zones, thresholdPercent) {
  const width = Number(rect?.width) || 0;
  const height = Number(rect?.height) || 0;
  if (!(width > 0) || !(height > 0)) return null;
  const x = clientX - (Number(rect.left) || 0);
  const y = clientY - (Number(rect.top) || 0);
  if (x < 0 || y < 0 || x > width || y > height) return null;
  const leftRightOnly = zonesInclude(zones, 'left')
    && zonesInclude(zones, 'right')
    && !zonesInclude(zones, 'center')
    && !zonesInclude(zones, 'top')
    && !zonesInclude(zones, 'bottom');
  const threshold = Number(thresholdPercent) > 0
    ? Number(thresholdPercent)
    : (leftRightOnly ? TAB_INSERT_PERCENT : DOCK_EDGE_PERCENT);
  const xp = (100 * x) / width;
  const yp = (100 * y) / height;
  if (zonesInclude(zones, 'left') && xp < threshold) return 'left';
  if (zonesInclude(zones, 'right') && xp > 100 - threshold) return 'right';
  if (zonesInclude(zones, 'top') && yp < threshold) return 'top';
  if (zonesInclude(zones, 'bottom') && yp > 100 - threshold) return 'bottom';
  if (!zonesInclude(zones, 'center')) return null;
  return 'center';
}

/** Screen-pixel pointer delta → layout CSS delta under the scaled shell. */
export function layoutDeltaFromPointer(dx, dy, scale) {
  const s = Number(scale) > 0 ? Number(scale) : 1;
  return { left: dx / s, top: dy / s };
}

/**
 * Dockview measures drop targets with offsetWidth (layout) and pointer
 * offsets from getBoundingClientRect (screen). Scale the layout size up so
 * both sides of the comparison are screen pixels.
 */
export function scaleAwareDropPositionResolver() {
  return {
    resolve({ x, y, width, height, zones, event }) {
      const node = asElement(event?.target);
      const scale = node ? readUiScale(node) : 1;
      const rect = {
        left: 0,
        top: 0,
        width: (Number(width) || 0) * scale,
        height: (Number(height) || 0) * scale,
      };
      const position = dropPositionInRect(rect, x, y, zones);
      return position ? { position, edge: false, edgeGroup: false } : null;
    },
  };
}

export const dockDropPositionResolver = scaleAwareDropPositionResolver();

function findBinding(panelId) {
  if (!panelId) return null;
  for (const [api, hooks] of liveApis) {
    const panel = api?.getPanel?.(panelId);
    if (panel) return { api, panel, hooks };
  }
  return null;
}

function groupElement(group) {
  return group?.element || null;
}

function groupForNode(api, node) {
  const el = asElement(node);
  if (!api || !el) return null;
  const groups = api.groups || [];
  for (const group of groups) {
    const root = groupElement(group);
    if (root && (root === el || root.contains(el))) return group;
  }
  return null;
}

function groupLocation(group) {
  return group?.api?.location?.type || group?.model?.location?.type || '';
}

function isLocked(group) {
  return Boolean(group?.api?.locked || group?.locked);
}

function isLayoutGroup(group) {
  const loc = groupLocation(group);
  return loc !== 'floating' && loc !== 'popout';
}

function contentZones() {
  return ['left', 'right', 'top', 'bottom', 'center'];
}

/** True when a Dockview drop would land in a floating or popout window. */
export function isFloatingDockTarget(group) {
  const loc = group?.api?.location?.type || group?.model?.location?.type || '';
  return loc === 'floating' || loc === 'popout';
}

/**
 * Stop Dockview from docking a panel into a floating window.
 * Returns true when the drop or overlay was refused.
 */
export function refuseFloatingGroupDock(event) {
  if (!isFloatingDockTarget(event?.group)) return false;
  event.preventDefault?.();
  return true;
}

function setDragThrough(on) {
  document.body?.classList?.toggle(THROUGH_BODY_CLASS, Boolean(on));
}

function tabInsertIndex(groupRoot, tab, clientX) {
  const tabs = [...(groupRoot?.querySelectorAll?.(TAB_SELECTOR) || [])];
  const index = tabs.indexOf(tab);
  if (index < 0) return tabs.length;
  const rect = tab.getBoundingClientRect();
  const before = clientX < rect.left + rect.width / 2;
  return before ? index : index + 1;
}

function previewBox(rect, position) {
  const width = rect.width;
  const height = rect.height;
  const edge = DOCK_EDGE_PERCENT / 100;
  if (position === 'left') return { left: rect.left, top: rect.top, width: width * edge, height };
  if (position === 'right') {
    return { left: rect.left + width * (1 - edge), top: rect.top, width: width * edge, height };
  }
  if (position === 'top') return { left: rect.left, top: rect.top, width, height: height * edge };
  if (position === 'bottom') {
    return { left: rect.left, top: rect.top + height * (1 - edge), width, height: height * edge };
  }
  return { left: rect.left, top: rect.top, width, height };
}

function ensurePreview() {
  if (previewEl?.isConnected) return previewEl;
  previewEl = document.createElement('div');
  previewEl.className = PREVIEW_CLASS;
  previewEl.setAttribute('aria-hidden', 'true');
  document.body.appendChild(previewEl);
  return previewEl;
}

function hidePreview() {
  if (!previewEl) return;
  previewEl.remove();
  previewEl = null;
}

function showPreview(rect, position) {
  if (!rect || !position) {
    hidePreview();
    return;
  }
  const box = previewBox(rect, position);
  const el = ensurePreview();
  el.style.left = `${box.left}px`;
  el.style.top = `${box.top}px`;
  el.style.width = `${Math.max(0, box.width)}px`;
  el.style.height = `${Math.max(0, box.height)}px`;
  el.dataset.position = position;
}

function clampOverlay(overlay, left, top) {
  const host = overlay?.parentElement;
  if (!host) return { left, top };
  const maxLeft = Math.max(0, host.clientWidth - overlay.offsetWidth);
  const maxTop = Math.max(0, host.clientHeight - overlay.offsetHeight);
  return {
    left: Math.min(maxLeft, Math.max(0, left)),
    top: Math.min(maxTop, Math.max(0, top)),
  };
}

function moveOverlay(state, clientX, clientY) {
  const delta = layoutDeltaFromPointer(clientX - state.startX, clientY - state.startY, state.scale);
  const next = clampOverlay(state.overlay, state.startLeft + delta.left, state.startTop + delta.top);
  forceFloatingOverlayLeftTop(state.overlay, next.left, next.top);
}

/**
 * Resolve a dock drop under the pointer. `ignoreOverlay` is the window being
 * dragged; hits inside it are skipped so the layout underneath can receive
 * the drop.
 */
export function resolveFloatingTabDrop(api, panel, clientX, clientY, ignoreOverlay) {
  if (!api || !panel || typeof document.elementsFromPoint !== 'function') return null;
  const stack = document.elementsFromPoint(clientX, clientY) || [];
  const hit = stack.find((node) => {
    const el = asElement(node);
    if (!el) return false;
    if (el.classList?.contains(PREVIEW_CLASS)) return false;
    if (ignoreOverlay && (el === ignoreOverlay || ignoreOverlay.contains(el))) return false;
    // Floating windows are not dock targets. Look through them to the layout.
    if (el.closest?.(OVERLAY_SELECTOR)) return false;
    return true;
  });
  if (!hit) return null;

  const tab = hit.closest?.(TAB_SELECTOR);
  if (tab && !tab.closest?.(OVERLAY_SELECTOR)) {
    const group = groupForNode(api, tab);
    if (group && group !== panel.group && isLayoutGroup(group) && !isLocked(group)) {
      const root = groupElement(group) || tab.closest('.dv-groupview');
      const side = dropPositionInRect(tab.getBoundingClientRect(), clientX, clientY, ['left', 'right']);
      if (side) {
        return {
          kind: 'tab',
          group,
          position: 'center',
          index: tabInsertIndex(root, tab, clientX),
          previewRect: tab.getBoundingClientRect(),
          previewPosition: side,
        };
      }
    }
  }

  const header = hit.closest?.('.dv-tabs-and-actions-container');
  if (header && !header.closest?.(OVERLAY_SELECTOR)) {
    const group = groupForNode(api, header);
    if (group && group !== panel.group && isLayoutGroup(group) && !isLocked(group)) {
      const rect = header.getBoundingClientRect();
      return {
        kind: 'header',
        group,
        position: 'center',
        previewRect: rect,
        previewPosition: 'center',
      };
    }
  }

  const group = groupForNode(api, hit);
  if (group && group !== panel.group && isLayoutGroup(group) && !isLocked(group)) {
    const root = groupElement(group);
    const rect = root?.getBoundingClientRect?.();
    const position = rect ? dropPositionInRect(rect, clientX, clientY, contentZones()) : null;
    if (position) {
      return {
        kind: 'content',
        group,
        position,
        previewRect: rect,
        previewPosition: position,
      };
    }
  }

  const dockRoot = api.element;
  if (dockRoot?.getBoundingClientRect) {
    const rect = dockRoot.getBoundingClientRect();
    const position = dropPositionInRect(rect, clientX, clientY, ['left', 'right', 'top', 'bottom']);
    if (position) {
      return {
        kind: 'edge',
        position,
        previewRect: rect,
        previewPosition: position,
      };
    }
  }
  return null;
}

const EDGE_DIRECTION = {
  left: 'left',
  right: 'right',
  top: 'above',
  bottom: 'below',
};

export function applyFloatingTabDrop(api, panel, drop) {
  if (!api || !panel || !drop) return false;
  try {
    if (drop.kind === 'edge') {
      const direction = EDGE_DIRECTION[drop.position];
      if (!direction || typeof api.addGroup !== 'function') return false;
      const group = api.addGroup({ direction });
      panel.api.moveTo({ group, position: 'center' });
      return true;
    }
    if (!drop.group) return false;
    const options = { group: drop.group, position: drop.position || 'center' };
    if (Number.isInteger(drop.index)) options.index = drop.index;
    panel.api.moveTo(options);
    return true;
  } catch {
    return false;
  }
}

function floatingTabFromEvent(event) {
  const target = asElement(event?.target);
  if (!target) return null;
  if (target.closest?.('button, .bb-window-chrome, .dv-default-tab-action')) return null;
  const tab = target.closest?.(TAB_SELECTOR);
  const overlay = tab?.closest?.(OVERLAY_SELECTOR);
  if (!tab || !overlay || !overlay.closest?.('.bb-app')) return null;
  return { tab, overlay };
}

function onPointerDown(event) {
  if (event.button != null && event.button !== 0) return;
  const found = floatingTabFromEvent(event);
  if (!found) return;
  const panelId = found.tab.dataset?.tabPanelId;
  const binding = findBinding(panelId);
  if (!binding) return;
  const loc = binding.panel.group?.api?.location?.type;
  if (loc !== 'floating') return;
  const origin = readFloatingOverlayOrigin(found.overlay);
  if (!origin) return;
  drag = {
    tab: found.tab,
    overlay: found.overlay,
    panelId,
    pointerId: event.pointerId,
    startX: event.clientX,
    startY: event.clientY,
    startLeft: origin.left,
    startTop: origin.top,
    scale: readUiScale(found.overlay),
    started: false,
    drop: null,
  };
  found.tab.draggable = false;
  try { found.tab.setPointerCapture?.(event.pointerId); } catch { /* ignore */ }
}

function beginDrag(state) {
  state.started = true;
  state.overlay.style.pointerEvents = 'none';
  document.body?.classList?.add(DRAG_BODY_CLASS);
  setDragThrough(true);
  const binding = findBinding(state.panelId);
  try { binding?.hooks?.onDragStart?.(); } catch { /* ignore */ }
  try { binding?.panel?.api?.setActive?.(); } catch { /* ignore */ }
}

function onPointerMove(event) {
  if (!drag) return;
  if (drag.pointerId != null && event.pointerId != null && event.pointerId !== drag.pointerId) return;
  const dx = event.clientX - drag.startX;
  const dy = event.clientY - drag.startY;
  if (!drag.started) {
    if ((dx * dx) + (dy * dy) < FLOAT_TAB_DRAG_THRESHOLD_PX * FLOAT_TAB_DRAG_THRESHOLD_PX) return;
    beginDrag(drag);
  }
  moveOverlay(drag, event.clientX, event.clientY);
  const binding = findBinding(drag.panelId);
  const drop = binding
    ? resolveFloatingTabDrop(binding.api, binding.panel, event.clientX, event.clientY, drag.overlay)
    : null;
  drag.drop = drop;
  if (drop) showPreview(drop.previewRect, drop.previewPosition);
  else hidePreview();
}

function finishDrag(event, { commit }) {
  const state = drag;
  drag = null;
  if (!state) return;
  hidePreview();
  document.body?.classList?.remove(DRAG_BODY_CLASS);
  setDragThrough(false);
  state.overlay.style.pointerEvents = '';
  state.tab.draggable = true;
  try { state.tab.releasePointerCapture?.(state.pointerId); } catch { /* ignore */ }

  const binding = findBinding(state.panelId);
  if (!state.started) return;

  suppressClick = true;
  if (!commit) {
    forceFloatingOverlayLeftTop(state.overlay, state.startLeft, state.startTop);
  } else {
    const drop = binding
      ? resolveFloatingTabDrop(
        binding.api,
        binding.panel,
        event?.clientX ?? state.startX,
        event?.clientY ?? state.startY,
        state.overlay,
      )
      : null;
    if (drop) applyFloatingTabDrop(binding.api, binding.panel, drop);
  }
  try { binding?.hooks?.onDragEnd?.(); } catch { /* ignore */ }
  try { binding?.hooks?.persist?.(); } catch { /* ignore */ }
}

function onPointerUp(event) {
  if (!drag) return;
  finishDrag(event, { commit: true });
}

function onPointerCancel(event) {
  if (!drag) return;
  finishDrag(event, { commit: false });
}

function onKeyDown(event) {
  if (!drag || event.key !== 'Escape') return;
  finishDrag(event, { commit: false });
}

function onDragStart(event) {
  const tab = asElement(event?.target)?.closest?.(TAB_SELECTOR);
  if (tab) setDragThrough(true);
  const found = floatingTabFromEvent(event);
  if (!found) return;
  const panelId = found.tab.dataset?.tabPanelId;
  const binding = findBinding(panelId);
  if (binding?.panel?.group?.api?.location?.type !== 'floating') return;
  event.preventDefault();
  event.stopPropagation();
}

function onDragEnd() {
  if (drag?.started) return;
  setDragThrough(false);
}

function onClickCapture(event) {
  if (!suppressClick) return;
  suppressClick = false;
  if (!floatingTabFromEvent(event)) return;
  event.preventDefault();
  event.stopPropagation();
}

/**
 * Bind a live dock API so floating tab drops can find their panels.
 * Returns an unbind function.
 */
export function bindFloatingTabDockApi(api, hooks = {}) {
  if (!api) return () => {};
  liveApis.set(api, hooks && typeof hooks === 'object' ? hooks : {});
  return () => {
    liveApis.delete(api);
  };
}

/**
 * Listen once per dock host. Safe to call from Level and workspace docks.
 * @returns {() => void}
 */
export function installFloatingTabDock(target = globalThis.window) {
  if (!target?.addEventListener) return () => {};
  installCount += 1;
  if (installCount === 1) {
    target.addEventListener('pointerdown', onPointerDown, true);
    target.addEventListener('pointermove', onPointerMove, true);
    target.addEventListener('pointerup', onPointerUp, true);
    target.addEventListener('pointercancel', onPointerCancel, true);
    target.addEventListener('keydown', onKeyDown, true);
    target.addEventListener('dragstart', onDragStart, true);
    target.addEventListener('dragend', onDragEnd, true);
    target.addEventListener('click', onClickCapture, true);
  }
  return () => {
    installCount = Math.max(0, installCount - 1);
    if (installCount > 0) return;
    target.removeEventListener('pointerdown', onPointerDown, true);
    target.removeEventListener('pointermove', onPointerMove, true);
    target.removeEventListener('pointerup', onPointerUp, true);
    target.removeEventListener('pointercancel', onPointerCancel, true);
    target.removeEventListener('keydown', onKeyDown, true);
    target.removeEventListener('dragstart', onDragStart, true);
    target.removeEventListener('dragend', onDragEnd, true);
    target.removeEventListener('click', onClickCapture, true);
    setDragThrough(false);
    if (drag) finishDrag(null, { commit: false });
    hidePreview();
  };
}

/** Test helper: clear module drag state. */
export function resetFloatingTabDockForTests() {
  drag = null;
  suppressClick = false;
  hidePreview();
  document.body?.classList?.remove(DRAG_BODY_CLASS);
  setDragThrough(false);
  liveApis.clear();
}
