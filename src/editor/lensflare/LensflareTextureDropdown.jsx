import { useEffect, useId, useRef, useState } from 'react';
import { AssetThumbnail } from '../assets/AssetThumbnail.jsx';
import { IconExpand } from '../../ui/icons.jsx';
import { helpProps } from '../../ui/hoverHelp/helpProps.js';
import { useOpenMenuScroll } from '../../ui/useOpenMenuScroll.js';

/**
 * Sprite / texture picker: closed control shows the current thumbnail;
 * open menu lists options with thumbnails (native <select> cannot show images).
 */
export function LensflareTextureDropdown({
  value = '',
  shapes = [],
  byId = null,
  onChange,
  disabled = false,
  label = 'Shape / texture',
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef(null);
  const menuRef = useRef(null);
  const listId = useId();
  useOpenMenuScroll(open, menuRef, { revealSelection: true });
  const selected = byId?.get?.(value) || shapes.find((t) => t.id === value) || null;
  const selectedName = selected?.name || value || 'Texture';
  // If current assignment isn't a lensflare shape, still show it as a one-off row so the value stays visible.
  const orphan = selected && !shapes.some((t) => t.id === value)
    ? [selected]
    : [];

  useEffect(() => {
    if (!open) return undefined;
    const onPointerDown = (event) => {
      if (!rootRef.current?.contains(event.target)) setOpen(false);
    };
    const onKeyDown = (event) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const pick = (id) => {
    onChange?.(id);
    setOpen(false);
  };

  const renderGroup = (heading, items) => {
    if (!items?.length) return null;
    return (
      <div className="bb-lensflare-tex-dd__group" role="group" aria-label={heading}>
        <div className="bb-lensflare-tex-dd__group-label">{heading}</div>
        {items.map((t) => {
          const isSelected = t.id === value;
          return (
            <button
              key={t.id}
              type="button"
              role="option"
              aria-selected={isSelected}
              className={`bb-lensflare-tex-dd__option${isSelected ? ' is-selected' : ''}`}
              onClick={() => pick(t.id)}
            >
              <span className="bb-lensflare-tex-dd__option-thumb">
                <AssetThumbnail asset={t.asset} size={36} />
              </span>
              <span className="bb-lensflare-tex-dd__option-name">{t.name}</span>
            </button>
          );
        })}
      </div>
    );
  };

  return (
    <div className="bb-field bb-lensflare-tex-dd" ref={rootRef} {...helpProps('lensflare.element.shape')}>
      <span className="bb-field__label">{label}</span>
      <button
        type="button"
        className={`bb-lensflare-tex-dd__trigger${open ? ' is-open' : ''}`}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        disabled={disabled}
        onClick={() => setOpen((v) => !v)}
      >
        <span className="bb-lensflare-tex-dd__trigger-thumb">
          <AssetThumbnail asset={selected?.asset} size={40} />
        </span>
        <span className="bb-lensflare-tex-dd__trigger-name">{selectedName}</span>
        <span className="bb-lensflare-tex-dd__chevron" aria-hidden>
          <IconExpand />
        </span>
      </button>
      {open ? (
        <div
          ref={menuRef}
          id={listId}
          className="bb-lensflare-tex-dd__menu"
          role="listbox"
          aria-label={label}
        >
          {renderGroup('Lensflare shapes', shapes)}
          {renderGroup('Current', orphan)}
          {!shapes.length && !orphan.length ? (
            <div className="bb-lensflare-tex-dd__empty">No lensflare textures</div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
