import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { toCatalogAsset } from '../../assets/assetCatalog.js';
import { publicAssetUrl } from '../../io/assetFileApi.js';
import { skyImageBeforeConversion } from '../../skybox/skyImageBeforeConversion.js';
import { helpProps } from '../../ui/hoverHelp/helpProps.js';
import { WindowCloseButton } from '../../ui/WindowCloseButton.jsx';
import { AssetSelect } from '../assets/AssetSelect.jsx';
import { AssetThumbnail } from '../assets/AssetThumbnail.jsx';

/**
 * Sky Works Sky image picker. Clicking the thumbnail opens the picture from
 * before Crop to 2:1 or Convert to HDR.
 */
export function SkyImageField({
  value = '',
  assets = [],
  registry = null,
  onChange,
}) {
  const [open, setOpen] = useState(false);
  const current = (registry?.assets || []).find((asset) => asset.id === value) || null;
  const before = skyImageBeforeConversion(registry?.assets, value);

  return (
    <div className="bb-field">
      <span className="bb-field__label">Sky image</span>
      <div className="bb-sky-image-pick">
        <button
          type="button"
          className="bb-sky-image-pick__preview"
          disabled={!current}
          aria-label="Show sky image before conversion"
          onClick={() => setOpen(true)}
          {...helpProps('skyboxEditor.skyImagePreview')}
        >
          {current ? (
            <AssetThumbnail asset={toCatalogAsset(current)} size={36} />
          ) : (
            <span className="bb-sky-image-pick__empty" aria-hidden="true" />
          )}
        </button>
        <AssetSelect
          value={value || ''}
          assets={assets}
          leading={[{ value: '', label: 'None (flat color)' }]}
          onChange={onChange}
        />
      </div>
      {open ? (
        <SkyImageBeforeConversionViewer
          current={current}
          before={before}
          onClose={() => setOpen(false)}
        />
      ) : null}
    </div>
  );
}

function SkyImageBeforeConversionViewer({ current, before, onClose }) {
  useEffect(() => {
    const onKey = (event) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  if (typeof document === 'undefined') return null;

  const url = before?.path ? publicAssetUrl(before.path) : '';
  const title = before?.name || current?.name || 'Sky image';

  return createPortal(
    <div className="bb-sky-image-viewer" role="presentation">
      <button
        type="button"
        className="bb-sky-image-viewer__backdrop"
        aria-label="Close sky image preview"
        onClick={onClose}
      />
      <section
        className="bb-sky-image-viewer__card"
        role="dialog"
        aria-modal="true"
        aria-label="Sky image before conversion"
      >
        <header className="bb-sky-image-viewer__bar">
          <span className="bb-sky-image-viewer__title">Before conversion</span>
          <span className="bb-sky-image-viewer__name">{title}</span>
          <WindowCloseButton onClick={onClose} title="Close sky image preview" />
        </header>
        {url ? (
          <img
            className="bb-sky-image-viewer__image"
            src={url}
            alt={`${title} before conversion`}
          />
        ) : (
          <p className="bb-muted">No picture from before conversion is linked to this sky image.</p>
        )}
      </section>
    </div>,
    document.body,
  );
}
