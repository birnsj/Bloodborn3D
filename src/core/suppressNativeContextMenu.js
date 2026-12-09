/**
 * App-wide block of the browser / OS native context menu.
 * Custom editor menus (openFromEvent, etc.) still run — preventDefault only
 * cancels the native default, not other listeners.
 *
 * Lives in core so the standalone player can install it without importing ui/editor.
 */

let refCount = 0;
let boundDoc = null;

function onContextMenu(event) {
  event?.preventDefault?.();
}

/**
 * Capture-phase document listener. Ref-counted / idempotent; returns a disposer.
 */
export function installSuppressNativeContextMenu(
  doc = typeof document !== 'undefined' ? document : null,
) {
  if (!doc?.addEventListener) {
    return () => {};
  }
  if (refCount === 0) {
    doc.addEventListener('contextmenu', onContextMenu, true);
    boundDoc = doc;
  }
  refCount += 1;
  let released = false;
  return () => {
    if (released) return;
    released = true;
    refCount = Math.max(0, refCount - 1);
    if (refCount === 0 && boundDoc) {
      boundDoc.removeEventListener('contextmenu', onContextMenu, true);
      boundDoc = null;
    }
  };
}
