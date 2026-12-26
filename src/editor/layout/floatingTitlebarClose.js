/**
 * Shared chrome for Dockview floating windows:
 * - one bar: the floating group's tab bar (Dockview tabbar drag handle)
 * - minimize / maximize-restore / close in the upper-right of that bar
 *
 * Close removes every panel in that floating group.
 * Minimize hides the overlay and adds a chip to the minimized-window tray.
 * Maximize fills the floating overlay host; restore returns the prior rect.
 * Move via the empty stretch of the tab bar; drag the tab to move the window and dock it.
 * Resize via the bottom-right corner (enlarged in CSS).
 *
 * Attachment survives StrictMode / Fast Refresh dispose: Dockview's onReady is one-shot,
 * so disconnecting the observer on soft dispose left floating windows with empty titlebars.
 */

import {
  pruneMinimizedWindowTray,
  removeMinimizedWindow,
  upsertMinimizedWindow,
} from '../../ui/minimizedWindowTrayStore.js';
import {
  allowCloseAssetEditor,
  assetEditorNeedsClosePrompt,
} from '../persistence/assetCloseGuard.js';

const FLOAT_HEADER_SELECTOR = '.dv-resize-container .dv-tabs-and-actions-container';
const MAX_MARGIN = 8;

/** @type {WeakMap<Element, { frame: string, preMin: string, restore: object | null, api: object | null }>} */
const chromeState = new WeakMap();
let traySeq = 0;

/** Live binding so the MutationObserver outlives StrictMode dispose (onReady is one-shot). */
const live = {
  token: 0,
  /** @type {MutationObserver | null} */
  mo: null,
  /** @type {object | null} */
  api: null,
  /** @type {ParentNode | null} */
  rootEl: null,
  /** @type {((api: object) => void) | null} */
  onClosed: null,
};

function parseCssPx(value) {
  const match = /^(-?\d+(?:\.\d+)?)px$/.exec(String(value || '').trim());
  return match ? Number(match[1]) : null;
}

function floatingOverlayFor(titlebarOrHandle) {
  return titlebarOrHandle?.closest?.('.dv-resize-container-with-titlebar')
    || titlebarOrHandle?.closest?.('.dv-resize-container')
    || null;
}

function floatingHostFor(overlay) {
  return overlay?.closest?.('.dv-floating-overlay-host')
    || overlay?.parentElement
    || null;
}

function getState(overlay) {
  let state = chromeState.get(overlay);
  if (!state) {
    state = { frame: 'normal', preMin: 'normal', restore: null, api: null };
    chromeState.set(overlay, state);
  }
  return state;
}

function readOverlayRect(overlay) {
  return {
    left: parseCssPx(overlay.style?.left) ?? overlay.offsetLeft ?? 0,
    top: parseCssPx(overlay.style?.top) ?? overlay.offsetTop ?? 0,
    width: overlay.offsetWidth || parseCssPx(overlay.style?.width) || 360,
    height: overlay.offsetHeight || parseCssPx(overlay.style?.height) || 240,
  };
}

function applyOverlayRect(overlay, rect) {
  if (!overlay || !rect) return;
  overlay.style.left = `${rect.left}px`;
  overlay.style.top = `${rect.top}px`;
  overlay.style.right = 'auto';
  overlay.style.bottom = 'auto';
  overlay.style.width = `${rect.width}px`;
  overlay.style.height = `${rect.height}px`;
}

function syncGroupSize(api, overlay, width, height) {
  if (!api?.groups?.length || !overlay) return;
  for (const group of api.groups) {
    if (group?.api?.location?.type !== 'floating') continue;
    const el = group.element;
    if (!el || !overlay.contains(el)) continue;
    try {
      group.api.setSize?.({ width, height });
    } catch {
      /* ignore */
    }
  }
}

function setFrameClasses(overlay, frame) {
  overlay.classList.toggle('bb-float-minimized', frame === 'minimized');
  overlay.classList.toggle('bb-float-maximized', frame === 'maximized');
}

function updateMaxButton(chrome, frame) {
  const maxBtn = chrome?.querySelector?.('[data-bb-float-max]');
  if (!maxBtn) return;
  const maximized = frame === 'maximized';
  maxBtn.title = maximized ? 'Restore' : 'Maximize';
  maxBtn.setAttribute('aria-label', maximized ? 'Restore' : 'Maximize');
  maxBtn.innerHTML = maximized
    ? '<svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true"><rect x="3" y="1.25" width="5.5" height="5.5" rx="0.6" fill="none" stroke="currentColor" stroke-width="1.15"/><rect x="1.25" y="3" width="5.5" height="5.5" rx="0.6" fill="none" stroke="currentColor" stroke-width="1.15"/></svg>'
    : '<svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true"><rect x="1.5" y="1.5" width="7" height="7" rx="0.75" fill="none" stroke="currentColor" stroke-width="1.25"/></svg>';
}

function updateMinButton(chrome, frame) {
  const minBtn = chrome?.querySelector?.('[data-bb-float-min]');
  if (!minBtn) return;
  const minimized = frame === 'minimized';
  minBtn.title = minimized ? 'Restore' : 'Minimize';
  minBtn.setAttribute('aria-label', minimized ? 'Restore' : 'Minimize');
}

function overlayTrayId(overlay) {
  if (!overlay.dataset) return null;
  if (!overlay.dataset.bbTrayId) {
    traySeq += 1;
    overlay.dataset.bbTrayId = `dock-float-${traySeq}`;
  }
  return overlay.dataset.bbTrayId;
}

function floatingOverlayTitle(overlay) {
  const tab = overlay?.querySelector?.('.dv-default-tab-content, .dv-tab, .dv-default-tab');
  const text = String(tab?.textContent || '').replace(/\s+/g, ' ').trim();
  return text || 'Window';
}

const PANEL_TRAY_KIND = {
  charactersEditor: 'characters',
  animationEditor: 'animation',
  videoEditor: 'video',
  materialEditor: 'materials',
  textureEditor: 'textures',
  particleEditor: 'particles',
  imageEditor: 'imageEdit',
  skyboxEditor: 'skybox',
  lensflareEditor: 'lensflare',
};

function floatingOverlayKind(api, overlay) {
  if (!api?.groups?.length || !overlay) return null;
  for (const group of api.groups) {
    const el = group?.element;
    if (!el || !overlay.contains(el)) continue;
    const panel = group.activePanel || group.panels?.[0] || null;
    const kind = PANEL_TRAY_KIND[panel?.id];
    if (kind) return kind;
  }
  return null;
}

function syncOverlayTray(api, overlay) {
  const id = overlayTrayId(overlay);
  if (!id) return;
  const state = getState(overlay);
  if (state.frame !== 'minimized' || overlay.parentNode == null) {
    removeMinimizedWindow(id);
    return;
  }
  const owner = state.api || api;
  upsertMinimizedWindow({
    id,
    title: floatingOverlayTitle(overlay),
    kind: floatingOverlayKind(owner, overlay),
    restore: () => {
      const chrome = overlay.querySelector?.('[data-bb-float-chrome]') || null;
      const next = state.preMin === 'maximized' ? 'maximized' : 'normal';
      applyFrame(owner, overlay, chrome, next);
      try {
        overlay.parentElement?.appendChild(overlay);
      } catch {
        /* ignore */
      }
    },
    close: () => {
      const header = overlay.querySelector?.(FLOAT_HEADER_SELECTOR)
        || overlay.querySelector?.('.dv-tabs-and-actions-container');
      if (header) void requestCloseFloatingGroup(owner, header);
    },
    isAlive: () => overlay.parentNode != null,
  });
}

function applyFrame(api, overlay, chrome, nextFrame) {
  const state = getState(overlay);
  const current = state.frame;
  state.api = api || state.api;

  if (nextFrame === current) return;

  if (current === 'normal') {
    state.restore = readOverlayRect(overlay);
  }

  if (nextFrame === 'minimized') {
    if (current !== 'minimized') state.preMin = current;
    const restore = state.restore || readOverlayRect(overlay);
    applyOverlayRect(overlay, restore);
    syncGroupSize(api, overlay, restore.width, restore.height);
  } else if (nextFrame === 'maximized') {
    const host = floatingHostFor(overlay);
    const hw = host?.clientWidth || window.innerWidth;
    const hh = host?.clientHeight || window.innerHeight;
    const rect = {
      left: MAX_MARGIN,
      top: MAX_MARGIN,
      width: Math.max(200, hw - MAX_MARGIN * 2),
      height: Math.max(80, hh - MAX_MARGIN * 2),
    };
    applyOverlayRect(overlay, rect);
    syncGroupSize(api, overlay, rect.width, rect.height);
  } else {
    const restore = state.restore || readOverlayRect(overlay);
    applyOverlayRect(overlay, restore);
    syncGroupSize(api, overlay, restore.width, restore.height);
  }

  state.frame = nextFrame;
  setFrameClasses(overlay, nextFrame);
  updateMaxButton(chrome, nextFrame);
  updateMinButton(chrome, nextFrame);
  syncOverlayTray(api, overlay);
}

function floatingPanelIdsForTitlebar(api, titlebar) {
  const host = floatingOverlayFor(titlebar) || titlebar?.parentElement;
  if (!api?.groups?.length || !host) return [];
  const ids = [];
  for (const group of api.groups) {
    if (group?.api?.location?.type !== 'floating') continue;
    const el = group.element;
    if (!el || !host.contains(el)) continue;
    for (const panel of group.panels || []) {
      if (panel?.id) ids.push(panel.id);
    }
  }
  return ids;
}

async function requestCloseFloatingGroup(api, titlebar) {
  const ids = floatingPanelIdsForTitlebar(api, titlebar);
  if (ids.some((id) => assetEditorNeedsClosePrompt(id))) {
    for (const id of ids) {
      if (!(await allowCloseAssetEditor(id))) return false;
    }
  }
  closeFloatingGroupForTitlebar(api, titlebar);
  return true;
}

function closeFloatingGroupForTitlebar(api, titlebar) {
  if (!api?.groups?.length || !titlebar) return;
  const host = floatingOverlayFor(titlebar) || titlebar.parentElement;
  if (!host) return;
  if (host.dataset?.bbTrayId) removeMinimizedWindow(host.dataset.bbTrayId);

  const groups = api.groups.filter((group) => {
    if (group?.api?.location?.type !== 'floating') return false;
    const el = group.element;
    return el && host.contains(el);
  });

  for (const group of groups) {
    try {
      group.api.close();
    } catch {
      const panels = [...(group.panels || [])];
      for (const panel of panels) {
        try {
          panel.api.close();
        } catch {
          /* ignore */
        }
      }
    }
  }
  // group.api.close() often skips onDidRemovePanel — sync top-bar tool highlights.
  queueMicrotask(() => {
    try {
      live.onClosed?.(api);
    } catch {
      /* ignore */
    }
  });
}

function makeChromeButton({ className, dataAttr, title, html, onClick }) {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = `bb-window-chrome__btn ${className}`;
  btn.setAttribute(dataAttr, '1');
  btn.title = title;
  btn.setAttribute('aria-label', title);
  btn.innerHTML = html;
  btn.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    e.stopPropagation();
  });
  btn.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    onClick(e);
  });
  return btn;
}

function ensureChromeButtons(api, header) {
  if (!header || header.querySelector('[data-bb-float-chrome]')) return;
  header.classList.add('bb-floating-tabbar');

  const chrome = document.createElement('div');
  chrome.className = 'bb-window-chrome bb-floating-tabbar__chrome';
  chrome.setAttribute('data-bb-float-chrome', '1');
  chrome.setAttribute('role', 'group');
  chrome.setAttribute('aria-label', 'Window controls');

  chrome.appendChild(makeChromeButton({
    className: 'bb-window-chrome__btn--min',
    dataAttr: 'data-bb-float-min',
    title: 'Minimize',
    html: '<svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true"><path d="M1 5h8" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="round"/></svg>',
    onClick: () => {
      const overlay = floatingOverlayFor(header);
      if (!overlay) return;
      const state = getState(overlay);
      if (state.frame === 'minimized') {
        applyFrame(api, overlay, chrome, state.preMin === 'maximized' ? 'maximized' : 'normal');
      } else {
        applyFrame(api, overlay, chrome, 'minimized');
      }
    },
  }));

  chrome.appendChild(makeChromeButton({
    className: 'bb-window-chrome__btn--max',
    dataAttr: 'data-bb-float-max',
    title: 'Maximize',
    html: '<svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true"><rect x="1.5" y="1.5" width="7" height="7" rx="0.75" fill="none" stroke="currentColor" stroke-width="1.25"/></svg>',
    onClick: () => {
      const overlay = floatingOverlayFor(header);
      if (!overlay) return;
      const state = getState(overlay);
      applyFrame(
        api,
        overlay,
        chrome,
        state.frame === 'maximized' ? 'normal' : 'maximized',
      );
    },
  }));

  chrome.appendChild(makeChromeButton({
    className: 'bb-window-chrome__btn--close',
    dataAttr: 'data-bb-float-close',
    title: 'Close',
    html: '<svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true"><path d="M2.2 2.2l5.6 5.6M7.8 2.2L2.2 7.8" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="round"/></svg>',
    onClick: () => {
      void requestCloseFloatingGroup(api, header);
    },
  }));

  header.appendChild(chrome);
}

function stripChrome(header) {
  header?.querySelector?.('[data-bb-float-chrome]')?.remove();
  header?.classList?.remove('bb-floating-tabbar', 'bb-floating-titlebar');
}

function scanLive() {
  const { api, rootEl } = live;
  if (!api || !rootEl?.querySelectorAll) return;
  rootEl.querySelectorAll(FLOAT_HEADER_SELECTOR).forEach((el) => {
    ensureChromeButtons(api, el);
  });
  // A float that docks takes its tab bar back into the grid. Drop the window buttons.
  rootEl.querySelectorAll('.bb-floating-tabbar').forEach((el) => {
    if (!el.closest?.('.dv-resize-container')) stripChrome(el);
  });
  // Strip legacy lower-left move grips (resize lives bottom-right only).
  rootEl.querySelectorAll('[data-bb-float-drag], .bb-floating-drag-handle').forEach((el) => {
    el.remove();
  });
  rootEl.querySelectorAll('.dv-resize-container.bb-float-minimized').forEach((overlay) => {
    syncOverlayTray(api, overlay);
  });
  pruneMinimizedWindowTray();
}

function clearInjectedChrome(rootEl) {
  if (!rootEl?.querySelectorAll) return;
  rootEl.querySelectorAll('[data-bb-float-chrome]').forEach((el) => {
    el.remove();
  });
  rootEl.querySelectorAll('[data-bb-float-close]').forEach((btn) => {
    if (!btn.closest?.('[data-bb-float-chrome]')) btn.remove();
  });
  rootEl.querySelectorAll('[data-bb-float-drag], .bb-floating-drag-handle').forEach((el) => {
    el.remove();
  });
  rootEl.querySelectorAll('.bb-floating-titlebar, .bb-floating-tabbar').forEach((el) => {
    el.classList.remove('bb-floating-titlebar', 'bb-floating-tabbar');
  });
  rootEl.querySelectorAll('.bb-float-minimized, .bb-float-maximized').forEach((el) => {
    const id = el.dataset?.bbTrayId;
    if (id) removeMinimizedWindow(id);
    el.classList.remove('bb-float-minimized', 'bb-float-maximized');
  });
  pruneMinimizedWindowTray();
}

/**
 * Hard detach (tests / full unmount). Soft dispose from attach() is a no-op on purpose.
 */
export function detachFloatingTitlebarCloseHard() {
  live.token += 1;
  live.mo?.disconnect();
  live.mo = null;
  clearInjectedChrome(live.rootEl);
  live.api = null;
  live.rootEl = null;
  live.onClosed = null;
}

/**
 * @param {object} api dockview api
 * @param {ParentNode} rootEl dock host element
 * @param {{ onClosed?: (api: object) => void }} [options]
 * @returns {() => void} soft dispose (does not kill the observer — onReady is one-shot)
 */
export function attachFloatingTitlebarClose(api, rootEl, options = {}) {
  if (!api || !rootEl?.querySelectorAll) {
    return () => {};
  }

  const token = ++live.token;
  live.api = api;
  live.rootEl = rootEl;
  live.onClosed = typeof options.onClosed === 'function' ? options.onClosed : null;
  live.mo?.disconnect();

  const mo = typeof MutationObserver === 'function'
    ? new MutationObserver(() => {
      if (live.token !== token) return;
      scanLive();
    })
    : null;
  live.mo = mo;
  mo?.observe(rootEl, { childList: true, subtree: true });
  scanLive();

  if (typeof window !== 'undefined') {
    window.__bbFloatChrome = live;
  }

  return () => {
    // Soft dispose — keep observer alive across StrictMode / Fast Refresh.
    if (live.token !== token) return;
  };
}

/** Force a scan (e.g. after opening a float if the observer missed the mutation). */
export function scanFloatingTitlebarChrome() {
  scanLive();
}

/**
 * Restore a minimized or maximized float to its normal frame.
 * Cascade uses this so every window has a usable size and title bar.
 */
export function restoreFloatingOverlayFrame(api, overlay) {
  if (!overlay) return false;
  const state = chromeState.get(overlay);
  if (!state || state.frame === 'normal') return false;
  const chrome = overlay.querySelector?.('[data-bb-float-chrome]') || null;
  applyFrame(api, overlay, chrome, 'normal');
  return true;
}

export { closeFloatingGroupForTitlebar as _closeFloatingGroupForTitlebarForTests };
