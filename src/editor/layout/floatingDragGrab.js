/**
 * Keeps a floating window under the cursor from the moment its title bar is pressed.
 *
 * Dockview takes its grab point on the first pointer move, not on the press, so any
 * movement between the press and that first move is lost and the window trails the
 * cursor by that distance. A quick drag loses a lot. This tracker records the press
 * and supplies the window position for every move through dockview's public
 * `transformFloatingGroupDrag` option, so dockview's drag code is left alone.
 */

const TITLEBAR_SELECTOR = '.dv-floating-titlebar';
const OVERLAY_SELECTOR = '.dv-resize-container';

function parseCssPx(value) {
  const match = /^(-?\d+(?:\.\d+)?)px$/.exec(String(value || '').trim());
  return match ? Number(match[1]) : null;
}

/** Pure tracker; `installFloatingGrabTracking` wires it to the window. */
export function createFloatingGrabTracker() {
  let grab = null; // { overlay, startX, startY, startLeft, startTop }
  let pointer = null; // latest client position seen during the drag

  function onPointerDown(event) {
    pointer = { x: event.clientX, y: event.clientY };
    grab = null;
    if (event.button !== 0) return;
    const bar = event.target?.closest?.(TITLEBAR_SELECTOR);
    const overlay = bar?.closest?.(OVERLAY_SELECTOR);
    if (!overlay) return;
    const startLeft = parseCssPx(overlay.style?.left);
    const startTop = parseCssPx(overlay.style?.top);
    // Bottom- or right-anchored windows are left to dockview's own maths.
    if (startLeft == null || startTop == null) return;
    grab = { overlay, startX: event.clientX, startY: event.clientY, startLeft, startTop };
  }

  function onPointerMove(event) {
    pointer = { x: event.clientX, y: event.clientY };
  }

  function onPointerEnd() {
    grab = null;
  }

  /** Dockview's `transformFloatingGroupDrag`: return the desired top/left, or undefined. */
  function transform({ group }) {
    if (!grab || !pointer) return undefined;
    const overlay = group?.element?.closest?.(OVERLAY_SELECTOR);
    if (overlay !== grab.overlay) return undefined;
    return {
      left: grab.startLeft + (pointer.x - grab.startX),
      top: grab.startTop + (pointer.y - grab.startY),
    };
  }

  return { onPointerDown, onPointerMove, onPointerEnd, transform };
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
