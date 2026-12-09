/**
 * @deprecated Lower-left move grips were removed — floating windows move from the
 * titlebar and resize from the bottom-right corner (`.bb-float-resize`).
 * Kept as a no-op export so any stale import fails loudly in review rather than
 * silently leaving a confusing left-corner grip.
 */
export function FloatingWindowDragHandle() {
  return null;
}
