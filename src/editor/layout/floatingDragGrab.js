/**
 * Keeps a floating window under the cursor from the moment its tab-bar move handle is pressed.
 *
 * Dockview takes its grab point on the first pointer move, not on the press, so any
 * movement between the press and that first move is lost and the window trails the
 * cursor by that distance. A quick drag loses a lot. This tracker records the press
 * and supplies the window position for every move through dockview's public
 * `transformFloatingGroupDrag` option, so dockview's drag code is left alone.
 *
 * Dockview also re-picks left vs right (and top vs bottom) anchoring every move
 * (`left > right` → switch to `right`). Near the midpoint that flips every frame and
 * feels like a snap. After each transform we force left/top CSS (microtask, before
 * paint) so the overlay never lands on right/bottom mid-drag.
 *
 * `.bb-app` may be CSS-scaled (`--bb-ui-scale`). Pointer deltas are screen pixels;
 * overlay `left`/`top` are layout pixels — divide by scale so the window tracks the
 * cursor. Dockview's post-setBounds clamp re-reads getBoundingClientRect (screen) and
 * writes those numbers back as CSS; the same microtask restores the layout position.
 */

/** Empty stretch of a floating tab bar. Dockview uses this as the move handle in tabbar mode. */
const MOVE_HANDLE_SELECTOR = '.dv-void-container';
const OVERLAY_SELECTOR = '.dv-resize-container';

function parseCssPx(value) {
  const match = /^(-?\d+(?:\.\d+)?)px$/.exec(String(value || '').trim());
  return match ? Number(match[1]) : null;
}

/** Layout-space UI scale for an element under `.bb-app` (1 when unscaled). */
export function readFloatingUiScale(el) {
  const app = el?.closest?.('.bb-app');
  if (!app || typeof getComputedStyle !== 'function') return 1;
  const raw = getComputedStyle(app).getPropertyValue('--bb-ui-scale');
  const n = Number.parseFloat(String(raw || '').trim());
  return Number.isFinite(n) && n > 0 ? n : 1;
}

/** Layout origin of a floating overlay (left/top), even when CSS uses right/bottom. */
export function readFloatingOverlayOrigin(overlay) {
  if (!overlay) return null;
  const left = parseCssPx(overlay.style?.left);
  const top = parseCssPx(overlay.style?.top);
  if (left != null && top != null) return { left, top };
  // Right- or bottom-anchored after a previous drag (dockview flips when closer
  // to that edge). offset* is relative to the floating overlay host.
  const offsetLeft = Number(overlay.offsetLeft);
  const offsetTop = Number(overlay.offsetTop);
  if (!Number.isFinite(offsetLeft) || !Number.isFinite(offsetTop)) return null;
  return { left: offsetLeft, top: offsetTop };
}

/** Pin overlay to left/top so dockview's mid-drag left↔right flip cannot stick. */
export function forceFloatingOverlayLeftTop(overlay, left, top) {
  if (!overlay?.style) return;
  overlay.style.left = `${left}px`;
  overlay.style.top = `${top}px`;
  overlay.style.right = 'auto';
  overlay.style.bottom = 'auto';
}

/** Pure tracker; `installFloatingGrabTracking` wires it to the window. */
export function createFloatingGrabTracker() {
  let grab = null; // { overlay, startX, startY, startLeft, startTop, scale }
  let pointer = null; // latest client position seen during the drag
  let hooks = {}; // { onGrabStart?, onGrabEnd? }

  function setHooks(next = {}) {
    hooks = next && typeof next === 'object' ? next : {};
  }

  function onPointerDown(event) {
    pointer = { x: event.clientX, y: event.clientY };
    grab = null;
    if (event.button !== 0) return;
    const bar = event.target?.closest?.(MOVE_HANDLE_SELECTOR);
    const overlay = bar?.closest?.(OVERLAY_SELECTOR);
    if (!bar || !overlay) return;
    const origin = readFloatingOverlayOrigin(overlay);
    if (!origin) return;
    grab = {
      overlay,
      startX: event.clientX,
      startY: event.clientY,
      startLeft: origin.left,
      startTop: origin.top,
      scale: readFloatingUiScale(overlay),
    };
    try { hooks.onGrabStart?.(); } catch { /* ignore */ }
  }

  function onPointerMove(event) {
    pointer = { x: event.clientX, y: event.clientY };
  }

  function onPointerEnd() {
    const was = grab;
    grab = null;
    if (was) {
      try { hooks.onGrabEnd?.(); } catch { /* ignore */ }
    }
  }

  /** Dockview's `transformFloatingGroupDrag`: return the desired top/left, or undefined. */
  function transform({ group }) {
    if (!grab || !pointer) return undefined;
    const overlay = group?.element?.closest?.(OVERLAY_SELECTOR);
    if (overlay !== grab.overlay) return undefined;
    const scale = grab.scale > 0 ? grab.scale : 1;
    const left = grab.startLeft + (pointer.x - grab.startX) / scale;
    const top = grab.startTop + (pointer.y - grab.startY) / scale;
    // setBounds runs after this return and may flip to right/bottom; restore before paint.
    const pinned = grab.overlay;
    queueMicrotask(() => {
      if (!grab || grab.overlay !== pinned) return;
      forceFloatingOverlayLeftTop(pinned, left, top);
    });
    return { left, top };
  }

  return { onPointerDown, onPointerMove, onPointerEnd, transform, setHooks };
}

/** Shared tracker used by the Level dock. */
export const floatingGrab = createFloatingGrabTracker();

/**
 * Listen in the capture phase so the tracker sees each pointer event before dockview's
 * own window listeners. Returns a disposer.
 */
export function installFloatingGrabTracking(tracker = floatingGrab, target = globalThis.window) {
  if (!target?.addEventListener) return () => {};
  const listeners = [
    ['pointerdown', tracker.onPointerDown],
    ['pointermove', tracker.onPointerMove],
    ['pointerup', tracker.onPointerEnd],
    ['pointercancel', tracker.onPointerEnd],
  ];
  for (const [type, fn] of listeners) target.addEventListener(type, fn, true);
  return () => {
    for (const [type, fn] of listeners) target.removeEventListener(type, fn, true);
  };
}
