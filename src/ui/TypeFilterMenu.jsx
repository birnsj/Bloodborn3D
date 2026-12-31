import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { helpProps } from './hoverHelp/helpProps.js';
import { useOpenMenuScroll } from './useOpenMenuScroll.js';

const MENU_MIN_WIDTH = 168;
const MENU_GAP = 4;
const VIEW_PAD = 8;

function placeFilterMenu(button, menu) {
  if (!button || !menu) return;
  const rect = button.getBoundingClientRect();
  const menuHeight = menu.offsetHeight || 240;
  const menuWidth = Math.max(MENU_MIN_WIDTH, menu.offsetWidth || MENU_MIN_WIDTH);
  const spaceBelow = window.innerHeight - rect.bottom - VIEW_PAD;
  const spaceAbove = rect.top - VIEW_PAD;
  const openUp = spaceBelow < Math.min(menuHeight, 160) && spaceAbove > spaceBelow;
  const maxHeight = Math.min(360, Math.max(96, (openUp ? spaceAbove : spaceBelow) - MENU_GAP));
  let left = rect.left;
  if (left + menuWidth > window.innerWidth - VIEW_PAD) left = rect.right - menuWidth;
  left = Math.max(VIEW_PAD, Math.min(left, window.innerWidth - menuWidth - VIEW_PAD));
  menu.style.position = 'fixed';
  menu.style.left = `${left}px`;
  menu.style.width = `${menuWidth}px`;
  menu.style.maxHeight = `${maxHeight}px`;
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
 * Filter button with a checkbox for every object type.
 * `enabledIds` is a Set of checked ids. All checked means no type is hidden.
 * The menu is portaled so docked panels with overflow:hidden cannot clip it.
 */
export function TypeFilterMenu({
  options,
  enabledIds,
  onChange,
  disabled = false,
  helpId = null,
  label = 'Filter',
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef(null);
  const buttonRef = useRef(null);
  const menuRef = useRef(null);
  useOpenMenuScroll(open, menuRef);
  const allOn = options.every((row) => enabledIds.has(row.id));
  const noneOn = options.every((row) => !enabledIds.has(row.id));
  const active = !allOn;

  useLayoutEffect(() => {
    if (!open) return undefined;
    const place = () => placeFilterMenu(buttonRef.current, menuRef.current);
    place();
    const frame = requestAnimationFrame(place);
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
    };
  }, [open, options.length]);

  useEffect(() => {
    if (!open) return undefined;
    const onDoc = (event) => {
      if (rootRef.current?.contains(event.target)) return;
      if (menuRef.current?.contains(event.target)) return;
      setOpen(false);
    };
    const onKey = (event) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDoc);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDoc);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const setAll = (on) => {
    onChange?.(new Set(on ? options.map((row) => row.id) : []));
  };

  const toggle = (id) => {
    const next = new Set(enabledIds);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    onChange?.(next);
  };

  const menu = open ? (
    <div
      className="bb-type-filter__menu"
      role="menu"
      aria-label={label}
      ref={menuRef}
    >
      <label className="bb-type-filter__row bb-type-filter__row--all">
        <input
          type="checkbox"
          checked={allOn}
          ref={(el) => {
            if (el) el.indeterminate = !allOn && !noneOn;
          }}
          onChange={() => setAll(!allOn)}
        />
        <span>All</span>
      </label>
      {options.map((row) => (
        <label key={row.id} className="bb-type-filter__row">
          <input
            type="checkbox"
            checked={enabledIds.has(row.id)}
            onChange={() => toggle(row.id)}
          />
          <span>{row.label}</span>
        </label>
      ))}
    </div>
  ) : null;

  return (
    <div className={`bb-type-filter${open ? ' is-open' : ''}${active ? ' is-active' : ''}`} ref={rootRef}>
      <button
        ref={buttonRef}
        type="button"
        className={`bb-btn${active ? ' bb-btn--active' : ''}`}
        disabled={disabled}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={label}
        onClick={() => { if (!disabled) setOpen((v) => !v); }}
        {...(helpId ? helpProps(helpId) : {})}
      >
        {label}
      </button>
      {menu && typeof document !== 'undefined' ? createPortal(menu, document.body) : null}
    </div>
  );
}
