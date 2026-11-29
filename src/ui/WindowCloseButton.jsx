/**
 * Upper-right window close control (×), used by floating panels and dialogs.
 */
export function WindowCloseButton({
  onClick,
  title = 'Close',
  className = '',
  ...rest
}) {
  return (
    <button
      type="button"
      className={`bb-window-close${className ? ` ${className}` : ''}`}
      title={title}
      aria-label={title}
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => {
        e.stopPropagation();
        onClick?.(e);
      }}
      {...rest}
    >
      ×
    </button>
  );
}
