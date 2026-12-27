/**
 * Shared floating-window caption controls: minimize, maximize/restore, close.
 * Modals keep WindowCloseButton (close only). Main app shell is unchanged.
 */
import { createElement } from 'react';
import { WINDOW_CHROME_ICONS } from './windowChromeIcons.js';

function ChromeIcon({ name }) {
  return (
    <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true" focusable="false">
      {WINDOW_CHROME_ICONS[name].map(([tag, attrs], index) => createElement(tag, { key: index, ...attrs }))}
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
        <ChromeIcon name="minimize" />
      </ChromeButton>
      <ChromeButton
        className="bb-window-chrome__btn--max"
        title={maxTitle}
        onClick={() => onMaximize?.()}
      >
        <ChromeIcon name={isMaximized ? 'restore' : 'maximize'} />
      </ChromeButton>
      <ChromeButton
        className="bb-window-chrome__btn--close"
        title={closeTitle}
        onClick={() => onClose?.()}
      >
        <ChromeIcon name="close" />
      </ChromeButton>
    </div>
  );
}
