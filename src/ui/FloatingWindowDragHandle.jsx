/**
 * Lower-left move grip for floating windows (pairs with the lower-right resize corner).
 * Parent supplies the drag start handler; this is the shared visible control.
 */
export function FloatingWindowDragHandle({
  onPointerDown,
  title = 'Drag to move',
  className = '',
  ...rest
}) {
  return (
    <div
      className={`bb-floating-drag-handle${className ? ` ${className}` : ''}`}
      role="presentation"
      title={title}
      aria-label={title}
      onPointerDown={onPointerDown}
      {...rest}
    />
  );
}
