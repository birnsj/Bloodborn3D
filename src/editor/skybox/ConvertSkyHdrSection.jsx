import { useMemo, useState } from 'react';
import { ASSET_KINDS, listByKind } from '../../assets/AssetRegistry.js';
import { publicAssetUrl } from '../../io/assetFileApi.js';
import {
  LDR_TO_HDR_STRENGTH_DEFAULT,
  LDR_TO_HDR_STRENGTH_MAX,
  LDR_TO_HDR_STRENGTH_MIN,
} from '../../skybox/ldrToHdr.js';
import { isLdrSkyImagePath } from '../../skybox/skyImage.js';
import { Collapsible } from '../../ui/Collapsible.jsx';
import { ScrubNumberInput } from '../../ui/ScrubNumberInput.jsx';
import { useAssetBrowser } from '../assets/AssetBrowserContext.jsx';
import { convertLdrImageUrlToHdr } from './convertLdrImageToHdr.js';

/** Converted HDR skies land with the other environment maps. */
const SKY_IMAGE_FOLDER = 'Environments';

/**
 * Inverse-tonemap a PNG/JPG (OpenArt / Generate / painted sky) into a Radiance `.hdr`.
 * Improves reflection punch; does not create a true photographic HDRI.
 */
export function ConvertSkyHdrSection({ onConverted }) {
  const { registry, importTexture } = useAssetBrowser();
  const sources = useMemo(
    () => listByKind(registry, ASSET_KINDS.texture)
      .filter((a) => isLdrSkyImagePath(a.path || a.originalName || ''))
      .sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''))),
    [registry],
  );
  const [sourceId, setSourceId] = useState('');
  const [strength, setStrength] = useState(LDR_TO_HDR_STRENGTH_DEFAULT);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  const source = sources.find((a) => a.id === sourceId) || null;

  async function onConvert() {
    if (!source) return;
    setBusy(true);
    setMessage('Converting to HDR…');
    let converted;
    try {
      converted = await convertLdrImageUrlToHdr(publicAssetUrl(source.path), { strength });
    } catch (err) {
      setBusy(false);
      setMessage(`Could not convert "${source.name}": ${err.message}`);
      return;
    }
    try {
      const name = converted.fileName.replace(/\.hdr$/i, '');
      const file = new File([converted.buffer], converted.fileName, {
        type: 'image/vnd.radiance',
      });
      const asset = await importTexture(file, {
        name,
        folder: SKY_IMAGE_FOLDER,
        select: false,
        notify: false,
      });
      onConverted?.(asset);
      setMessage(
        `Saved "${asset.name}" (${converted.width}×${converted.height} HDR) from "${source.name}". Highlight strength ${strength}. This is an expanded LDR sky, not a photo HDRI.`,
      );
    } catch (err) {
      setMessage(`Converted, but not saved: ${err.message}`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Collapsible title="Convert to HDR" storageKey="skyboxEditor.convertHdr" defaultOpen={false}>
      <p className="bb-muted">
        Turns a PNG/JPG panorama (OpenArt, Generate sky, or painted) into a `.hdr` environment map with expanded highlights. Useful for reflections; not as accurate as a real Poly Haven / ambientCG HDRI.
      </p>
      <label className="bb-field">
        <span className="bb-field__label">Source image</span>
        <select
          className="bb-select"
          value={sourceId}
          disabled={busy}
          onChange={(e) => setSourceId(e.target.value)}
        >
          <option value="">Choose a PNG or JPG</option>
          {sources.map((a) => (
            <option key={a.id} value={a.id}>{a.name}</option>
          ))}
        </select>
      </label>
      <label className="bb-field">
        <span className="bb-field__label">Highlight strength</span>
        <ScrubNumberInput
          value={strength}
          min={LDR_TO_HDR_STRENGTH_MIN}
          max={LDR_TO_HDR_STRENGTH_MAX}
          step={0.5}
          disabled={busy}
          onChange={(v) => setStrength(Number(v) || LDR_TO_HDR_STRENGTH_DEFAULT)}
        />
      </label>
      <div className="bb-skybox-editor__row-actions">
        <button
          type="button"
          className="bb-btn bb-btn--primary"
          disabled={busy || !source}
          onClick={() => void onConvert()}
        >
          Convert and save
        </button>
      </div>
      {message ? <p className="bb-muted" role="status">{message}</p> : null}
    </Collapsible>
  );
}
