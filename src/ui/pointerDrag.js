/** Window-level pointer drags (move / resize) that always let go of their listeners. */
import { useCallback, useEffect, useRef } from 'react';

/**
 * Follow the pointer until it is released or cancelled.
 * @param {{ onMove?: (event: PointerEvent) => void, onEnd?: () => void }} handlers
 *   `onEnd` runs exactly once: release, cancel, or the returned stop().
 * @returns {() => void} stop
 */
export function startPointerDrag({ onMove, onEnd } = {}) {
  let live = true;
  const move = (event) => onMove?.(event);
  const stop = () => {
    if (!live) return;
    live = false;
    window.removeEventListener('pointermove', move);
    window.removeEventListener('pointerup', stop);
    window.removeEventListener('pointercancel', stop);
    onEnd?.();
  };
  window.addEventListener('pointermove', move);
  window.addEventListener('pointerup', stop);
  window.addEventListener('pointercancel', stop);
  return stop;
}

/**
 * One drag at a time for a component. Unmounting mid-drag ends it like a release, so a position
 * that would have been saved on release is still saved.
 * @returns {(handlers: Parameters<typeof startPointerDrag>[0]) => void}
 */
export function usePointerDrag() {
  const stopRef = useRef(null);
  useEffect(() => () => stopRef.current?.(), []);
  return useCallback((handlers) => {
    stopRef.current?.();
    stopRef.current = startPointerDrag(handlers);
  }, []);
}
