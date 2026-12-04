import { useMemo, useState } from 'react';
import { ASSET_KINDS, listByKind } from '../../assets/AssetRegistry.js';
import { publicAssetUrl } from '../../io/assetFileApi.js';
import { isLdrSkyImagePath } from '../../skybox/skyImage.js';
import { Collapsible } from '../../ui/Collapsible.jsx';
import { ScrubNumberInput } from '../../ui/ScrubNumberInput.jsx';
import { useAssetBrowser } from '../assets/AssetBrowserContext.jsx';
import { cropImageUrlToPanoramaPng } from './cropImage.js';

/** Cropped images go beside the other sky images in Environments. */
const SKY_IMAGE_FOLDER = 'Environments';

/**
 * Crops a PNG or JPG texture to 2:1 inside the editor. The result is saved as a new texture
 * and flagged as a sky image, so the source is never changed.
 */
export function SkyCropSection({ onCropped }) {
  const { registry, importTexture, updateTextureMeta } = useAssetBrowser();
  const sources = useMemo(
    () => listByKind(registry, ASSET_KINDS.texture)
      .filter((a) => isLdrSkyImagePath(a.path || a.originalName || ''))
      .sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''))),
    [registry],
  );
  const [sourceId, setSourceId] = useState('');
  const [anchorPercent, setAnchorPercent] = useState(50);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  const source = sources.find((a) => a.id === sourceId) || null;

  async function onCrop() {
    if (!source) return;
    setBusy(true);
    setMessage('Cropping…');
    let cropped;
    try {
      cropped = await cropImageUrlToPanoramaPng(publicAssetUrl(source.path), anchorPercent / 100);
    } catch (err) {
      setBusy(false);
      setMessage(`Could not crop "${source.name}": ${err.message}`);
      return;
    }
    try {
      const name = `Cropped sky ${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}`;
      const file = new File([cropped.blob], `${name}.png`, { type: 'image/png' });
      const asset = await importTexture(file, { name, folder: SKY_IMAGE_FOLDER, select: false, notify: false });
      await updateTextureMeta(asset.id, { skyImage: true });
      onCropped?.(asset);
      setMessage(`Saved "${asset.name}" (${cropped.width}×${cropped.height}, 2:1) from "${source.name}" as a sky image.`);
    } catch (err) {
      setMessage(`Cropped, but not saved: ${err.message}`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Collapsible title="Crop to 2:1" storageKey="skyboxEditor.crop" defaultOpen={false}>
      <label className="bb-field">
        <span className="bb-field__label">Source image</span>
        <select className="bb-select" value={sourceId} onChange={(e) => setSourceId(e.target.value)}>
          <option value="">Choose an image</option>
          {sources.map((a) => (
            <option key={a.id} value={a.id}>{a.name}</option>
          ))}
        </select>
      </label>
      <label className="bb-field">
        <span className="bb-field__label">Vertical position</span>
        {/* Slider for quick picks; the scrub box for exact values (whole percent). */}
        <span className="bb-skybox-editor__slider-number">
          <input
            type="range"
            className="bb-skybox-editor__slider"
            min={0}
            max={100}
            step={1}
            value={anchorPercent}
            onChange={(e) => setAnchorPercent(Number(e.target.value))}
          />
          <ScrubNumberInput
            className="bb-input bb-skybox-editor__slider-input"
            min={0}
            max={100}
            step={1}
            value={anchorPercent}
            onChange={(v) => setAnchorPercent(Math.round(v))}
          />
        </span>
      </label>
      <p className="bb-muted">
        Wide images keep their full height and lose the sides. Tall images keep their full width and
        lose the top and bottom, at this position (0 = top, 100 = bottom). Nothing is stretched.
      </p>
      <div className="bb-skybox-editor__row-actions">
        <button
          type="button"
          className="bb-btn bb-btn--primary"
          disabled={busy || !source}
          onClick={() => void onCrop()}
        >
          Crop and save
        </button>
      </div>
      {message ? <p className="bb-muted" role="status">{message}</p> : null}
    </Collapsible>
  );
}
