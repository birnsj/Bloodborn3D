import { LocalSelectionTransfer, PanelTransfer } from 'dockview-react';
import {
  DOCK_PANELS,
  floatPanelAt,
  isTabTearOffDrag,
} from './dockLayout.js';

/** Host class while a docked-tab drag is past the undock threshold. */
export const DOCK_TEARING_OFF_CLASS = 'bb-dock-tearing-off';

/** Clear dockview's in-flight panel drag payload so a drop cannot re-dock. */
export function clearDockPanelDragTransfer() {
  try {
    LocalSelectionTransfer.getInstance().clearData(PanelTransfer.prototype);
  } catch {
    /* ignore */
  }
}

function clientPoint(event) {
  const native = event?.nativeEvent ?? event;
  return {
    clientX: native?.clientX ?? 0,
    clientY: native?.clientY ?? 0,
  };
}

function isTabStripDrop(kind) {
  return kind === 'tab' || kind === 'header_space';
}

/**
 * Whether to hide Dockview drop overlays during a docked-tab drag.
 * Past tear-off distance → suppress all (undocking). Short drag → allow tab
 * strip only (reorder); suppress content/edge blue boxes.
 */
export function shouldSuppressOverlayDuringTabDrag(drag, kind, clientX, clientY) {
  if (!drag || drag.settled || drag.floated) return false;
  if (isTabTearOffDrag(drag, clientX, clientY)) return true;
  return !isTabStripDrop(kind);
}

/**
 * Single shared binding. A bind-token stops React StrictMode's first-mount
 * dispose from wiping the remount's api (same api object, newer token).
 */
let live = {
  token: 0,
  api: null,
  persistDockLayout: null,
  skip: new Set([DOCK_PANELS.viewport.id]),
  tabDrag: null,
};
let bindToken = 0;

function setTearingClass(on) {
  const host = live.api?.element;
  if (!host?.classList) return;
  host.classList.toggle(DOCK_TEARING_OFF_CLASS, Boolean(on));
}

function beginDrag(panelId, clientX, clientY) {
  const { api, skip } = live;
  if (!api || !panelId || skip.has(panelId)) return;
  const panel = api.getPanel(panelId);
  if (!panel) return;
  const loc = panel.group?.api?.location?.type;
  if (loc === 'floating' || loc === 'popout') return;
  live.tabDrag = {
    panelId,
    startX: clientX,
    startY: clientY,
    lastX: clientX,
    lastY: clientY,
    settled: false,
    floated: false,
  };
  setTearingClass(false);
}

function notePointer(clientX, clientY) {
  const drag = live.tabDrag;
  if (!drag || drag.settled || drag.floated) return;
  if (clientX === 0 && clientY === 0) return;
  drag.lastX = clientX;
  drag.lastY = clientY;
  setTearingClass(isTabTearOffDrag(drag, clientX, clientY));
}

function endDrag() {
  setTearingClass(false);
  live.tabDrag = null;
}

function makeWindow(clientX, clientY) {
  const { api, skip, persistDockLayout, tabDrag } = live;
  if (!api || !tabDrag || tabDrag.floated) return false;
  const { panelId } = tabDrag;
  if (!panelId || skip.has(panelId)) return false;
  const panel = api.getPanel(panelId);
  if (!panel) return false;
  const loc = panel.group?.api?.location?.type;
  if (loc === 'floating' || loc === 'popout') return false;

  tabDrag.floated = true;
  tabDrag.settled = true;
  setTearingClass(false);
  const ok = floatPanelAt(api, panel, clientX, clientY, {
    skipPanelIds: [...skip],
  });
  clearDockPanelDragTransfer();
  if (ok) persistDockLayout?.();
  return ok;
}

function tryFloatAt(clientX, clientY) {
  const drag = live.tabDrag;
  if (!drag || drag.settled || drag.floated) return false;
  const x = clientX || drag.lastX;
  const y = clientY || drag.lastY;
  if (!isTabTearOffDrag(drag, x, y)) return false;
  return makeWindow(x, y);
}

function onDragStartCapture(e) {
  const tab = e.target?.closest?.('.dv-tab');
  const panelId = tab?.dataset?.tabPanelId;
  if (!panelId) return;
  beginDrag(panelId, e.clientX, e.clientY);
}

function onDragMove(e) {
  if (!live.tabDrag) return;
  notePointer(e.clientX, e.clientY);
}

function onDragEnd() {
  const drag = live.tabDrag;
  if (!drag) return;
  tryFloatAt(drag.lastX, drag.lastY);
  endDrag();
}

let listenersInstalled = false;
function ensureListeners() {
  if (listenersInstalled) return;
  listenersInstalled = true;
  document.addEventListener('dragstart', onDragStartCapture, true);
  window.addEventListener('drag', onDragMove, true);
  window.addEventListener('dragover', onDragMove, true);
  window.addEventListener('dragend', onDragEnd, true);
}

function handleWillShowOverlay(event) {
  const drag = live.tabDrag;
  if (!drag || drag.settled || drag.floated) return false;
  const { clientX, clientY } = clientPoint(event);
  notePointer(clientX, clientY);
  if (!shouldSuppressOverlayDuringTabDrag(drag, event?.kind, clientX, clientY)) {
    return false;
  }
  event.preventDefault();
  return true;
}

function handleWillDrop(event) {
  const drag = live.tabDrag;
  if (!drag || drag.floated) return false;

  if (isTabStripDrop(event?.kind)) {
    drag.settled = true;
    setTearingClass(false);
    return false;
  }

  const { clientX, clientY } = clientPoint(event);
  notePointer(clientX, clientY);

  if (!isTabTearOffDrag(drag, clientX, clientY)) return false;

  event.preventDefault();
  makeWindow(clientX, clientY);
  return true;
}

/**
 * Drag a docked tab off → floating window.
 *
 * Drop on a tab strip = reorder. Past ~40px travel = undock (no blue overlays).
 */
export function createDockTabTearOffController(api, {
  persistDockLayout,
  skipPanelIds = [DOCK_PANELS.viewport.id],
} = {}) {
  const token = ++bindToken;
  live.token = token;
  live.api = api;
  live.persistDockLayout = persistDockLayout;
  live.skip = new Set(skipPanelIds);
  live.tabDrag = null;
  setTearingClass(false);
  ensureListeners();

  // Dev probe — confirms the live binding survived StrictMode.
  if (typeof window !== 'undefined') {
    window.__bbDockTear = live;
  }

  // Subscribe here and keep alive across StrictMode dispose (onReady is one-shot).
  if (typeof api.onWillDragPanel === 'function') {
    api.onWillDragPanel((event) => {
      if (live.token !== token) return;
      const panel = event?.panel;
      if (!panel) return;
      const { clientX, clientY } = clientPoint(event);
      beginDrag(panel.id, clientX, clientY);
    });
  }

  if (typeof api.onDidDrop === 'function') {
    api.onDidDrop((event) => {
      if (live.token !== token) return;
      const drag = live.tabDrag;
      if (!drag || drag.floated) return;
      if (isTabStripDrop(event?.kind)) {
        drag.settled = true;
        setTearingClass(false);
      }
    });
  }

  if (typeof api.onWillShowOverlay === 'function') {
    api.onWillShowOverlay((event) => {
      if (live.token !== token) return;
      handleWillShowOverlay(event);
    });
  }

  if (typeof api.onWillDrop === 'function') {
    api.onWillDrop((event) => {
      if (live.token !== token) return;
      handleWillDrop(event);
    });
  }

  return {
    // Intentionally empty — StrictMode must not unsubscribe tear-off handlers.
    disposables: [{
      dispose() {
        if (live.token !== token) return;
        live.tabDrag = null;
        setTearingClass(false);
      },
    }],
    onWillShowOverlay: handleWillShowOverlay,
    onWillDrop: handleWillDrop,
  };
}
