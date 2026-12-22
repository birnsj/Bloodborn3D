import { helpProps } from '../../ui/hoverHelp/helpProps.js';

/** Viewport-style action chip (on = pressed). Used for exclusive preview modes such as material shapes. */
export function DisplayActionChip({
  label,
  on = false,
  titleOn,
  titleOff,
  helpId = null,
  ariaLabel = null,
  onToggle,
}) {
  const pressed = Boolean(on);
  return (
    <button
      type="button"
      className={`bb-viewport-pane-chip bb-viewport-pane-chip--action${pressed ? ' is-active' : ''}`}
      title={pressed ? (titleOn || label) : (titleOff || label)}
      aria-pressed={pressed}
      aria-label={ariaLabel || label}
      onClick={(e) => {
        e.stopPropagation();
        onToggle?.(!pressed);
      }}
      onPointerDown={(e) => e.stopPropagation()}
      {...(helpId ? helpProps(helpId) : {})}
    >
      {label}
    </button>
  );
}
