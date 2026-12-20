/**
 * Dockview measures floating windows with getBoundingClientRect (screen pixels)
 * and writes those numbers back as CSS left/top/width/height.
 *
 * The editor shell is drawn with `transform: scale(uiScale)`, so CSS pixels on a
 * float are layout pixels. At any scale other than 100%, each dock layout pass
 * rewrites every open float toward the origin (85% → position × 0.85), and a
 * saved size comes back as the on-screen size.
 *
 * While no float drag or resize is in progress, report layout rectangles for the
 * floating overlay host and its windows. Dockview's clamp and serialize then
 * stay in the same units as the CSS it writes. During a drag or resize, leave
 * screen rectangles alone: those gestures mix pointer client coordinates with
 * the same measurements. Resize writes are converted back to layout pixels
 * after Dockview's pointer handler.
 */

import { readFloatingUiScale } from './floatingDragGrab.js';

const HOST_CLASS = 'dv-floating-overlay-host';
const OVERLAY_CLASS = 'dv-resize-container';

let installed = false;
let pointerDepth = 0;
/** @type {HTMLElement | null} */
let resizeOverlay = null;

function parseCssPx(value) {
  const match = /^(-?\d+(?:\.\d+)?)px$/.exec(String(value || '').trim());
  return match ? Number(match[1]) : null;
}

/** True for the floating overlay host or a floating window frame under the scaled shell. */
export function isFloatingScaleTarget(el) {
  if (!el?.classList || !el.closest?.('.bb-app')) return false;
  return el.classList.contains(HOST_CLASS) || el.classList.contains(OVERLAY_CLASS);
}

/**
 * Convert a screen rectangle into the layout pixels Dockview should store.
 * Differences between two converted rectangles stay correct even when the
 * scaled shell is not at the viewport origin, because both share that origin.
 */
export function screenRectToLayoutRect(rect, scale) {
  const s = Number(scale) > 0 ? Number(scale) : 1;
  const x = (Number(rect?.x ?? rect?.left) || 0) / s;
  const y = (Number(rect?.y ?? rect?.top) || 0) / s;
  const width = (Number(rect?.width) || 0) / s;
  const height = (Number(rect?.height) || 0) / s;
  if (typeof DOMRect === 'function') return new DOMRect(x, y, width, height);
  return {
    x, y, width, height,
    left: x, top: y, right: x + width, bottom: y + height,
  };
}

/** Divide a Dockview screen-pixel CSS write back into layout pixels. */
export function layoutPxFromScreenWrite(screenPx, scale) {
  const s = Number(scale) > 0 ? Number(scale) : 1;
  const n = Number(screenPx);
  if (!Number.isFinite(n)) return n;
  return n / s;
}

function scaleOf(el) {
  return readFloatingUiScale(el);
}

function shouldReportLayoutRect(el) {
  if (pointerDepth > 0) return false;
  if (!isFloatingScaleTarget(el)) return false;
  return scaleOf(el) !== 1;
}

/**
 * After a resize frame, Dockview has written screen pixels into the overlay
 * style. Convert position and size to layout pixels so the window follows the
 * cursor at the current UI scale.
 */
export function correctFloatingResizeWrite(overlay, scale = scaleOf(overlay)) {
  if (!overlay?.style) return false;
  const s = Number(scale) > 0 ? Number(scale) : 1;
  if (s === 1) return false;
  let changed = false;
  for (const prop of ['left', 'top', 'right', 'bottom', 'width', 'height']) {
    const n = parseCssPx(overlay.style[prop]);
    if (n == null) continue;
    overlay.style[prop] = `${layoutPxFromScreenWrite(n, s)}px`;
    changed = true;
  }
  return changed;
}

function resizeHandleOverlay(target) {
  const handle = target?.closest?.('[class*="dv-resize-handle"]');
  if (!handle) return null;
  const overlay = handle.closest?.(`.${OVERLAY_CLASS}`);
  return overlay?.closest?.('.bb-app') ? overlay : null;
}

function onPointerDown(event) {
  if (event.button != null && event.button !== 0) return;
  const overlay = resizeHandleOverlay(event.target);
  if (overlay) {
    resizeOverlay = overlay;
    pointerDepth += 1;
    return;
  }
  // Move drags mix clientX with getBoundingClientRect; keep screen rects until release.
  if (event.target?.closest?.(`.${OVERLAY_CLASS} .dv-void-container`)
    || (event.shiftKey && event.target?.closest?.(`.${OVERLAY_CLASS}`))) {
    pointerDepth += 1;
  }
}

function onPointerMove() {
  if (!resizeOverlay) return;
  const overlay = resizeOverlay;
  queueMicrotask(() => {
    if (resizeOverlay !== overlay) return;
    correctFloatingResizeWrite(overlay);
  });
}

function onPointerUp() {
  if (resizeOverlay) {
    const overlay = resizeOverlay;
    // Dockview's pointerup can clamp once more after the last move.
    queueMicrotask(() => correctFloatingResizeWrite(overlay));
    resizeOverlay = null;
  }
  if (pointerDepth > 0) pointerDepth -= 1;
}

/**
 * Install once. Safe to call from every dock host; later calls are no-ops.
 * @returns {() => void} disposer used by tests
 */
export function installFloatingUiScaleCorrection(target = globalThis.window) {
  if (installed || !target?.addEventListener) return () => {};
  const proto = globalThis.HTMLElement?.prototype;
  if (!proto?.getBoundingClientRect) return () => {};

  installed = true;
  const original = proto.getBoundingClientRect;
  proto.getBoundingClientRect = function getBoundingClientRect() {
    const rect = original.call(this);
    if (!shouldReportLayoutRect(this)) return rect;
    return screenRectToLayoutRect(rect, scaleOf(this));
  };

  const down = (event) => onPointerDown(event);
  const move = (event) => onPointerMove(event);
  const up = () => onPointerUp();
  target.addEventListener('pointerdown', down, true);
  target.addEventListener('pointermove', move, true);
  target.addEventListener('pointerup', up, true);
  target.addEventListener('pointercancel', up, true);

  return () => {
    proto.getBoundingClientRect = original;
    target.removeEventListener('pointerdown', down, true);
    target.removeEventListener('pointermove', move, true);
    target.removeEventListener('pointerup', up, true);
    target.removeEventListener('pointercancel', up, true);
    installed = false;
    pointerDepth = 0;
    resizeOverlay = null;
  };
}

/** Test helper: whether a float gesture is currently holding screen-pixel measures. */
export function floatingUiScalePointerActive() {
  return pointerDepth > 0;
}
