import { useCallback, useRef } from 'react';

/**
 * Drag bar between two panes. `axis="x"` is a vertical bar between columns, `"y"` a horizontal
 * bar between rows; `onDelta` gets the pointer movement along that axis.
 */
export function SplitterHandle({
  axis = 'x', className = '', onDelta, ariaLabel, title,
}) {
  const dragging = useRef(false);

  const onPointerDown = useCallback((e) => {
    e.preventDefault();
    dragging.current = true;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    e.currentTarget.classList.add('is-dragging');
  }, []);

  const onPointerMove = useCallback((e) => {
    if (!dragging.current) return;
    onDelta?.(axis === 'y' ? e.movementY : e.movementX);
  }, [axis, onDelta]);

  const onPointerUp = useCallback((e) => {
    if (!dragging.current) return;
    dragging.current = false;
    e.currentTarget.classList.remove('is-dragging');
    try {
      e.currentTarget.releasePointerCapture?.(e.pointerId);
    } catch {
      // ignore
    }
  }, []);

  return (
    <div
      className={`${axis === 'y' ? 'bb-resize-h' : 'bb-resize-v'}${className ? ` ${className}` : ''}`}
      role="separator"
      aria-orientation={axis === 'y' ? 'horizontal' : 'vertical'}
      aria-label={ariaLabel}
      title={title || ariaLabel}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
    />
  );
}
