import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AssetThumbnail } from '../assets/AssetThumbnail.jsx';
import { useOpenMenuScroll } from '../../ui/useOpenMenuScroll.js';

const MENU_THUMB = 28;

function placeMenu(anchor) {
  if (!anchor) return null;
  const spaceBelow = window.innerHeight - anchor.bottom - 8;
  const spaceAbove = anchor.top - 8;
  const openUp = spaceBelow < 140 && spaceAbove > spaceBelow;
  const maxHeight = Math.min(280, Math.max(96, openUp ? spaceAbove : spaceBelow));
  const width = Math.max(anchor.width, 220);
  const left = Math.min(
    Math.max(8, anchor.right - width),
    Math.max(8, window.innerWidth - width - 8),
  );
  return {
    position: 'fixed',
    left,
    width,
    maxHeight,
    zIndex: 10100,
    ...(openUp
      ? { bottom: window.innerHeight - anchor.top + 2, top: 'auto' }
      : { top: anchor.bottom + 2, bottom: 'auto' }),
  };
}

/** Thumbnail list of parent materials, opened from Choose parent material. */
export function MaterialParentMenu({ anchor, assets = [], onPick, onClose }) {
  const menuRef = useRef(null);
  const [menuStyle, setMenuStyle] = useState(() => placeMenu(anchor?.getBoundingClientRect?.() || anchor));
  useOpenMenuScroll(Boolean(anchor), menuRef);

  useLayoutEffect(() => {
    const update = () => setMenuStyle(placeMenu(anchor?.getBoundingClientRect?.() || anchor));
    update();
    window.addEventListener('resize', update);
    window.addEventListener('scroll', update, true);
    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('scroll', update, true);
    };
  }, [anchor]);

  useEffect(() => {
    const onPointerDown = (event) => {
      if (menuRef.current?.contains(event.target)) return;
      if (anchor?.contains?.(event.target)) return;
      onClose?.();
    };
    const onKeyDown = (event) => {
      if (event.key === 'Escape') onClose?.();
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [anchor, onClose]);

  if (!anchor || typeof document === 'undefined') return null;

  return createPortal(
    <div
      ref={menuRef}
      className="bb-asset-select__menu"
      role="listbox"
      aria-label="Parent materials"
      style={menuStyle || undefined}
    >
      {assets.map((asset) => (
        <button
          key={asset.id}
          type="button"
          role="option"
          className="bb-asset-select__option"
          onClick={() => onPick?.(asset.id)}
        >
          <span className="bb-asset-select__thumb">
            <AssetThumbnail asset={asset} size={MENU_THUMB} />
          </span>
          <span className="bb-asset-select__name">{asset.name || asset.id}</span>
        </button>
      ))}
      {!assets.length ? (
        <div className="bb-asset-select__empty">No parent materials</div>
      ) : null}
    </div>,
    document.body,
  );
}
