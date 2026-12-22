import { createPortal } from 'react-dom';
import { WindowCloseButton } from '../../ui/WindowCloseButton.jsx';
import { helpProps } from '../../ui/hoverHelp/helpProps.js';
import { useDraggableDialog } from '../../ui/dialogs/useDraggableDialog.js';
import {
  CUSTOM_THEME_FIELDS,
  DEFAULT_CUSTOM_THEME,
  normalizeCustomTheme,
  normalizeHexColor,
} from '../../ui/colorThemes.js';

export function ColorThemeDialog({ customTheme, onChange, onClose }) {
  const { dialogRef, headerDragProps } = useDraggableDialog(true);
  const colors = normalizeCustomTheme(customTheme);

  const setField = (id, value) => {
    const fallback = colors[id] || DEFAULT_CUSTOM_THEME[id];
    onChange({ ...colors, [id]: normalizeHexColor(value, fallback) });
  };

  return createPortal(
    <div className="bb-dialog-root">
      <button
        type="button"
        className="bb-dialog-backdrop"
        aria-label="Dismiss custom theme"
        onClick={onClose}
      />
      <div
        ref={dialogRef}
        className="bb-dialog bb-dialog--theme"
        role="dialog"
        aria-modal="true"
        aria-labelledby="bb-theme-custom-title"
      >
        <div className="bb-dialog__header bb-dialog__header--window" {...headerDragProps}>
          <h2 id="bb-theme-custom-title" className="bb-dialog__title">Custom Theme</h2>
          <WindowCloseButton onClick={onClose} />
        </div>
        <div className="bb-dialog__body bb-theme-custom">
          {CUSTOM_THEME_FIELDS.map((field) => (
            <label key={field.id} className="bb-theme-custom__row" {...helpProps('view.theme')}>
              <span>{field.label}</span>
              <input
                type="color"
                value={colors[field.id]}
                aria-label={field.label}
                onChange={(event) => setField(field.id, event.target.value)}
              />
              <input
                className="bb-input"
                type="text"
                spellCheck={false}
                value={colors[field.id]}
                aria-label={`${field.label} hex`}
                onChange={(event) => setField(field.id, event.target.value)}
              />
            </label>
          ))}
        </div>
        <div className="bb-dialog__footer">
          <button
            type="button"
            className="bb-btn"
            onClick={() => onChange({ ...DEFAULT_CUSTOM_THEME })}
          >
            Reset to Dark
          </button>
          <button type="button" className="bb-btn bb-btn--primary" onClick={onClose}>
            Done
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
