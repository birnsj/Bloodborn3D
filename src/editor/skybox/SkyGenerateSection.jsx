import { useState } from 'react';
import {
  SKY_GENERATION_DEFAULT_QUALITY,
  SKY_GENERATION_DEFAULT_SIZE_ID,
  SKY_GENERATION_MAX_PROMPT_CHARS,
  SKY_GENERATION_QUALITIES,
  SKY_GENERATION_SIZES,
} from '../../skybox/skyGeneration.js';
import { estimateOpenAiSky, generateOpenAiSky } from '../../io/openaiClient.js';
import { Collapsible } from '../../ui/Collapsible.jsx';
import { useAssetBrowser } from '../assets/AssetBrowserContext.jsx';

/** Imported sky images go here, beside the HDR skies in Environments. */
const SKY_IMAGE_FOLDER = 'Environments';

/**
 * Generate a sky panorama with OpenAI: Estimate prices one image, then Approve and generate spends
 * exactly that estimate once. Any change to the prompt, size or quality clears the estimate, so
 * the author always approves the cost of what will be sent.
 */
export function SkyGenerateSection({ onGenerated }) {
  const { importTexture, updateTextureMeta } = useAssetBrowser();
  const [prompt, setPrompt] = useState('');
  const [sizeId, setSizeId] = useState(SKY_GENERATION_DEFAULT_SIZE_ID);
  const [quality, setQuality] = useState(SKY_GENERATION_DEFAULT_QUALITY);
  const [estimate, setEstimate] = useState(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  const canEstimate = !busy && prompt.trim().length > 0 && prompt.length <= SKY_GENERATION_MAX_PROMPT_CHARS;

  // Any input change makes the current estimate stale.
  const onPromptChange = (value) => { setPrompt(value); setEstimate(null); };
  const onSizeChange = (value) => { setSizeId(value); setEstimate(null); };
  const onQualityChange = (value) => { setQuality(value); setEstimate(null); };

  async function onEstimate() {
    setBusy(true);
    setMessage('Pricing the image…');
    try {
      const next = await estimateOpenAiSky({ prompt, sizeId, quality });
      setEstimate(next);
      setMessage('');
    } catch (err) {
      setEstimate(null);
      setMessage(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function onApprove() {
    if (!estimate) return;
    const approved = estimate;
    setBusy(true);
    setMessage('Generating one sky image. This can take a minute or two.');
    let generated;
    try {
      generated = await generateOpenAiSky({ estimateId: approved.estimateId, confirmSpend: true });
    } catch (err) {
      // The estimate is spent or expired either way, so the author needs a fresh estimate.
      setEstimate(null);
      setMessage(err.message);
      setBusy(false);
      return;
    }
    setEstimate(null);
    try {
      const name = `Generated sky ${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}`;
      const file = new File([pngBlobFromBase64(generated.imageBase64)], `${name}.png`, { type: 'image/png' });
      const asset = await importTexture(file, { name, folder: SKY_IMAGE_FOLDER, select: false, notify: false });
      await updateTextureMeta(asset.id, { skyImage: true });
      onGenerated?.(asset);
      setMessage(`Saved "${asset.name}" (${generated.width}×${generated.height}) as a sky image and set it on this Skybox. Save the Skybox to keep it.`);
    } catch (err) {
      setMessage(`Generated, but not saved: ${err.message}`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Collapsible title="Generate sky" storageKey="skyboxEditor.generate" defaultOpen={false}>
      <label className="bb-field">
        <span className="bb-field__label">Prompt</span>
        <textarea
          className="bb-input"
          rows={3}
          maxLength={SKY_GENERATION_MAX_PROMPT_CHARS}
          value={prompt}
          placeholder="Describe the sky, for example: stormy dusk over a dry plain"
          onChange={(e) => onPromptChange(e.target.value)}
        />
      </label>
      <label className="bb-field">
        <span className="bb-field__label">Size (2:1)</span>
        <select
          className="bb-select"
          value={sizeId}
          onChange={(e) => onSizeChange(e.target.value)}
        >
          {SKY_GENERATION_SIZES.map((s) => (
            <option key={s.id} value={s.id}>{`${s.width} × ${s.height}`}</option>
          ))}
        </select>
      </label>
      <label className="bb-field">
        <span className="bb-field__label">Quality</span>
        <select
          className="bb-select"
          value={quality}
          onChange={(e) => onQualityChange(e.target.value)}
        >
          {SKY_GENERATION_QUALITIES.map((q) => (
            <option key={q} value={q}>{q}</option>
          ))}
        </select>
      </label>
      <div className="bb-skybox-editor__row-actions">
        <button type="button" className="bb-btn" disabled={!canEstimate} onClick={() => void onEstimate()}>
          Estimate
        </button>
        <button
          type="button"
          className="bb-btn bb-btn--primary"
          disabled={busy || !estimate}
          onClick={() => void onApprove()}
        >
          Approve and generate
        </button>
      </div>
      {estimate ? (
        <p className="bb-muted" role="status">
          One image, {estimate.width} × {estimate.height}, {estimate.quality}: estimated {estimate.estimatedUsdLabel}.
          {' '}{estimate.estimateBasis}
        </p>
      ) : null}
      {message ? <p className="bb-muted" role="status">{message}</p> : null}
    </Collapsible>
  );
}

function pngBlobFromBase64(base64) {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return new Blob([bytes], { type: 'image/png' });
}
