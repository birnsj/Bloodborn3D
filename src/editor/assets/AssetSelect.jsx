import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { toCatalogAsset } from '../../assets/assetCatalog.js';
import { IconExpand } from '../../ui/icons.jsx';
import { AssetThumbnail } from './AssetThumbnail.jsx';
import { scrollOpenMenuSelection } from '../../ui/openMenuScroll.js';
import { useOpenMenuScroll } from '../../ui/useOpenMenuScroll.js';

const THUMB = 22;
const MENU_THUMB = 28;

function catalogFor(asset) {
  if (!asset) return null;
  if (asset.preview) return asset;
  if (asset.kind) return toCatalogAsset(asset) || asset;
  return {
    id: asset.id,
    name: asset.name || asset.id,
    type: asset.type || null,
    preview: null,
  };
}

function optionLabel(asset, labelFor) {
  if (labelFor) return labelFor(asset);
  return asset?.name || asset?.id || '';
}

/**
 * Asset picker. The closed control and the open list show each asset's Content
 * Browser thumbnail. A visually hidden native select keeps existing tests and
 * labels working; the visible button is what the user opens.
 */
export function AssetSelect({
  value = '',
  assets = [],
  groups = null,
  leading = [],
  trailing = [],
  onChange,
  disabled = false,
  emptyLabel = 'None',
  labelFor = null,
  className = 'bb-select',
  ariaLabel,
  id,
}) {
  const [open, setOpen] = useState(false);
  const [menuStyle, setMenuStyle] = useState(null);
  const rootRef = useRef(null);
  const triggerRef = useRef(null);
  const menuRef = useRef(null);
  const listId = useId();
  useOpenMenuScroll(open, menuRef, { revealSelection: true });

  const flatAssets = useMemo(() => {
    if (groups?.length) return groups.flatMap((group) => group.assets || []);
    return assets;
  }, [assets, groups]);

  const selectedAsset = flatAssets.find((asset) => asset.id === value) || null;
  const selectedLead = [...leading, ...trailing].find((opt) => opt.value === value) || null;
  const selectedName = selectedAsset
    ? optionLabel(selectedAsset, labelFor)
    : (selectedLead?.label || (value ? value : emptyLabel));
  const selectedThumb = selectedAsset ? catalogFor(selectedAsset) : null;

  const placeMenu = () => {
    const trigger = triggerRef.current;
    if (!trigger) return;
    const rect = trigger.getBoundingClientRect();
    const spaceBelow = window.innerHeight - rect.bottom - 8;
    const spaceAbove = rect.top - 8;
    const openUp = spaceBelow < 140 && spaceAbove > spaceBelow;
    const maxHeight = Math.min(280, Math.max(96, openUp ? spaceAbove : spaceBelow));
    setMenuStyle({
      position: 'fixed',
      left: Math.max(8, rect.left),
      width: Math.max(rect.width, 180),
      maxHeight,
      zIndex: 10100,
      ...(openUp
        ? { bottom: window.innerHeight - rect.top + 2, top: 'auto' }
        : { top: rect.bottom + 2, bottom: 'auto' }),
    });
  };

  useLayoutEffect(() => {
    if (!open) return undefined;
    placeMenu();
    const frame = requestAnimationFrame(() => {
      placeMenu();
      scrollOpenMenuSelection(menuRef.current);
    });
    const onReposition = () => placeMenu();
    window.addEventListener('resize', onReposition);
    window.addEventListener('scroll', onReposition, true);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('resize', onReposition);
      window.removeEventListener('scroll', onReposition, true);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return undefined;
    const onPointerDown = (event) => {
      if (rootRef.current?.contains(event.target)) return;
      if (menuRef.current?.contains(event.target)) return;
      setOpen(false);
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

  const pick = (next) => {
    onChange?.(next);
    setOpen(false);
  };

  const renderAsset = (asset) => {
    const thumb = catalogFor(asset);
    const isSelected = asset.id === value;
    return (
      <button
        key={asset.id}
        type="button"
        role="option"
        aria-selected={isSelected}
        className={`bb-asset-select__option${isSelected ? ' is-selected' : ''}`}
        onClick={() => pick(asset.id)}
      >
        <span className="bb-asset-select__thumb">
          <AssetThumbnail asset={thumb} size={MENU_THUMB} />
        </span>
        <span className="bb-asset-select__name">{optionLabel(asset, labelFor)}</span>
      </button>
    );
  };

  const renderPlain = (opt) => {
    const isSelected = opt.value === value;
    return (
      <button
        key={opt.value || opt.label}
        type="button"
        role="option"
        aria-selected={isSelected}
        className={`bb-asset-select__option${isSelected ? ' is-selected' : ''}`}
        onClick={() => pick(opt.value)}
      >
        <span className="bb-asset-select__name">{opt.label}</span>
      </button>
    );
  };

  const menu = open ? (
    <div
      ref={menuRef}
      id={listId}
      className="bb-asset-select__menu"
      role="listbox"
      aria-label={ariaLabel || 'Assets'}
      style={menuStyle || undefined}
    >
      {leading.map(renderPlain)}
      {groups?.length
        ? groups.map((group) => (
          <div key={group.label} className="bb-asset-select__group" role="group" aria-label={group.label}>
            <div className="bb-asset-select__group-label">{group.label}</div>
            {(group.assets || []).map(renderAsset)}
          </div>
        ))
        : flatAssets.map(renderAsset)}
      {trailing.map(renderPlain)}
      {!flatAssets.length && !leading.length && !trailing.length ? (
        <div className="bb-asset-select__empty">{emptyLabel}</div>
      ) : null}
    </div>
  ) : null;

  return (
    <div className="bb-asset-select" ref={rootRef}>
      <button
        ref={triggerRef}
        type="button"
        className={`bb-asset-select__trigger${open ? ' is-open' : ''}`}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        aria-label={ariaLabel}
        disabled={disabled}
        onClick={() => setOpen((current) => !current)}
      >
        {selectedThumb ? (
          <span className="bb-asset-select__thumb">
            <AssetThumbnail asset={selectedThumb} size={THUMB} />
          </span>
        ) : null}
        <span className="bb-asset-select__name">{selectedName}</span>
        <span className="bb-asset-select__chevron" aria-hidden>
          <IconExpand />
        </span>
      </button>
      <select
        id={id}
        className={`bb-asset-select__native ${className}`}
        tabIndex={-1}
        aria-hidden="true"
        disabled={disabled}
        value={value}
        onChange={(event) => onChange?.(event.target.value)}
      >
        {leading.map((opt) => (
          <option key={`lead-${opt.value}`} value={opt.value}>{opt.label}</option>
        ))}
        {!leading.length && value === '' ? <option value="">{emptyLabel}</option> : null}
        {groups?.length
          ? groups.map((group) => (
            <optgroup key={group.label} label={group.label}>
              {(group.assets || []).map((asset) => (
                <option key={asset.id} value={asset.id}>{optionLabel(asset, labelFor)}</option>
              ))}
            </optgroup>
          ))
          : flatAssets.map((asset) => (
            <option key={asset.id} value={asset.id}>{optionLabel(asset, labelFor)}</option>
          ))}
        {value && !flatAssets.some((asset) => asset.id === value)
          && ![...leading, ...trailing].some((opt) => opt.value === value)
          ? <option value={value}>{value}</option>
          : null}
        {trailing.map((opt) => (
          <option key={`trail-${opt.value}`} value={opt.value}>{opt.label}</option>
        ))}
      </select>
      {menu && typeof document !== 'undefined' ? createPortal(menu, document.body) : null}
    </div>
  );
}
