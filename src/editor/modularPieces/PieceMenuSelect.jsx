import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { helpProps } from '../../ui/hoverHelp/helpProps.js';
import { useOpenMenuScroll } from '../../ui/useOpenMenuScroll.js';

const MENU_GAP = 2;
const VIEW_PAD = 8;

function placeMenu(button, menu) {
  if (!button || !menu) return;
  const rect = button.getBoundingClientRect();
  const menuWidth = Math.max(rect.width, menu.offsetWidth || rect.width);
  const menuHeight = menu.offsetHeight || 160;
  const spaceBelow = window.innerHeight - rect.bottom - VIEW_PAD;
  const spaceAbove = rect.top - VIEW_PAD;
  const openUp = spaceBelow < Math.min(menuHeight, 120) && spaceAbove > spaceBelow;
  let left = rect.left;
  if (left + menuWidth > window.innerWidth - VIEW_PAD) left = rect.right - menuWidth;
  left = Math.max(VIEW_PAD, Math.min(left, window.innerWidth - menuWidth - VIEW_PAD));
  menu.style.position = 'fixed';
  menu.style.left = `${left}px`;
  menu.style.minWidth = `${rect.width}px`;
  menu.style.zIndex = '10100';
  if (openUp) {
    menu.style.top = 'auto';
    menu.style.bottom = `${window.innerHeight - rect.top + MENU_GAP}px`;
  } else {
    menu.style.bottom = 'auto';
    menu.style.top = `${rect.bottom + MENU_GAP}px`;
  }
}

/**
 * Row dropdown drawn on document.body. A native select inside the floating
 * window can open, then apply the neighbouring choice, because the window
 * layer is transformed.
 */
export function PieceMenuSelect({
  value,
  options,
  onChange,
  disabled = false,
  ariaLabel,
  placeholder = '',
  helpId = null,
  disabledReason = null,
}) {
  const [open, setOpen] = useState(false);
  const buttonRef = useRef(null);
  const menuRef = useRef(null);
  const listId = useId();
  useOpenMenuScroll(open, menuRef, { revealSelection: true });
  const selected = options.find((option) => String(option.value) === String(value));
  const label = selected?.label || placeholder;

  useLayoutEffect(() => {
    if (!open) return undefined;
    const place = () => placeMenu(buttonRef.current, menuRef.current);
    place();
    const frame = requestAnimationFrame(place);
    window.addEventListener('resize', place);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('resize', place);
    };
  }, [open, options.length]);

  useEffect(() => {
    if (!open) return undefined;
    const onDoc = (event) => {
      if (buttonRef.current?.contains(event.target)) return;
      if (menuRef.current?.contains(event.target)) return;
      setOpen(false);
    };
    const onKey = (event) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        setOpen(false);
        buttonRef.current?.focus();
      }
    };
    const onScroll = (event) => {
      if (menuRef.current?.contains(event.target)) return;
      setOpen(false);
    };
    document.addEventListener('mousedown', onDoc);
    document.addEventListener('keydown', onKey, true);
    window.addEventListener('scroll', onScroll, true);
    return () => {
      document.removeEventListener('mousedown', onDoc);
      document.removeEventListener('keydown', onKey, true);
      window.removeEventListener('scroll', onScroll, true);
    };
  }, [open]);

  const choose = (option) => {
    if (option.disabled) return;
    setOpen(false);
    if (String(option.value) !== String(value)) onChange(option.value);
    buttonRef.current?.focus();
  };

  const menu = open && typeof document !== 'undefined' ? createPortal(
    <div
      ref={menuRef}
      id={listId}
      className="bb-modpiece__menu"
      role="listbox"
      aria-label={ariaLabel}
    >
      {options.map((option) => (
        <button
          key={String(option.value)}
          type="button"
          role="option"
          data-value={String(option.value)}
          aria-selected={String(option.value) === String(value)}
          disabled={option.disabled}
          className={`bb-modpiece__menu-option${String(option.value) === String(value) ? ' is-selected' : ''}`}
          onClick={() => choose(option)}
        >
          {option.thumb ? <img className="bb-modpiece__menu-thumb" src={option.thumb} alt="" /> : null}
          {option.label}
        </button>
      ))}
    </div>,
    document.body,
  ) : null;

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        className="bb-input bb-modpiece__menu-btn"
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        disabled={disabled}
        {...helpProps(helpId, disabled ? disabledReason : null)}
        onClick={() => setOpen((current) => !current)}
        onKeyDown={(event) => {
          if (disabled) return;
          if (event.key === 'ArrowDown' || event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            setOpen(true);
          }
        }}
      >
        {selected?.thumb ? <img className="bb-modpiece__menu-thumb" src={selected.thumb} alt="" /> : null}
        <span>{label}</span>
      </button>
      {menu}
    </>
  );
}
