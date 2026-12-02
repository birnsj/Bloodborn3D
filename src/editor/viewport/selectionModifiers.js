/**
 * Shift, Ctrl and Cmd all add to the selection instead of replacing it.
 * Kept in one place so the viewport, marquee and outliner agree.
 */
export function isAdditiveSelectEvent(e) {
  return Boolean(e && (e.shiftKey || e.ctrlKey || e.metaKey));
}
