/**
 * Shared floating-window caption controls: minimize, maximize/restore, close.
 * Modals keep WindowCloseButton (close only). Main app shell is unchanged.
 */

function IconMinimize() {
  return (
    <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true" focusable="false">
      <path d="M1 5h8" fill="none" stroke="currentColor" strokeWidth="1.25" strokeLinecap="round" />
    </svg>
  );
}

function IconMaximize() {
  return (
    <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true" focusable="false">
      <rect
        x="1.5"
        y="1.5"
        width="7"
        height="7"
        rx="0.75"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.25"
      />
    </svg>
  );
}

function IconRestore() {
  return (
    <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true" focusable="false">
      <rect
        x="3"
        y="1.25"
        width="5.5"
        height="5.5"
        rx="0.6"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.15"
      />
      <rect
        x="1.25"
        y="3"
        width="5.5"
        height="5.5"
        rx="0.6"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.15"
      />
    </svg>
  );
}

function IconClose() {
  return (
    <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true" focusable="false">
      <path
        d="M2.2 2.2l5.6 5.6M7.8 2.2L2.2 7.8"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.25"
        strokeLinecap="round"
      />
    </svg>
  );
}

function ChromeButton({
  className = '',
  title,
  onClick,
  children,
  ...rest
}) {
  return (
    <button
      type="button"
      className={`bb-window-chrome__btn${className ? ` ${className}` : ''}`}
      title={title}
      aria-label={title}
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => {
        e.stopPropagation();
        onClick?.(e);
      }}
      {...rest}
    >
      {children}
    </button>
  );
}

/**
 * @param {object} props
 * @param {boolean} [props.isMinimized]
 * @param {boolean} [props.isMaximized]
 * @param {() => void} [props.onMinimize]
 * @param {() => void} [props.onMaximize]
 * @param {() => void} [props.onClose]
 * @param {string} [props.className]
 * @param {string} [props.closeTitle]
 */
export function WindowChromeButtons({
  isMinimized = false,
  isMaximized = false,
  onMinimize,
  onMaximize,
  onClose,
  className = '',
  closeTitle = 'Close',
  ...rest
}) {
  const maxTitle = isMaximized ? 'Restore' : 'Maximize';
  const minTitle = isMinimized ? 'Restore' : 'Minimize';

  return (
    <div
      className={`bb-window-chrome${className ? ` ${className}` : ''}`}
      role="group"
      aria-label="Window controls"
      {...rest}
    >
      <ChromeButton
        className="bb-window-chrome__btn--min"
        title={minTitle}
        onClick={() => onMinimize?.()}
      >
        <IconMinimize />
      </ChromeButton>
      <ChromeButton
        className="bb-window-chrome__btn--max"
        title={maxTitle}
        onClick={() => onMaximize?.()}
      >
        {isMaximized ? <IconRestore /> : <IconMaximize />}
      </ChromeButton>
      <ChromeButton
        className="bb-window-chrome__btn--close"
        title={closeTitle}
        onClick={() => onClose?.()}
      >
        <IconClose />
      </ChromeButton>
    </div>
  );
}
