import { useState } from 'react';
import { estimateOpenAiImage, generateOpenAiImage } from '../../io/openaiClient.js';
import { trackProjectWork } from '../persistence/projectWork.js';
import { Collapsible } from '../../ui/Collapsible.jsx';
import { useAssetBrowser } from '../assets/AssetBrowserContext.jsx';
import { generatedSkyFileName, pngBase64ToFile } from './generatedSkyFile.js';

/** Generated skies go beside the other sky images, the same folder as cropped ones. */
const SKY_IMAGE_FOLDER = 'Environments';

/** Mirrors the server's offered sizes (src/dev/openai/openaiImage.js). */
const SIZE_CHOICES = [
  { size: '2048x1024', label: '2048 × 1024 (2K panorama)' },
  { size: '2560x1280', label: '2560 × 1280 (larger panorama)' },
];

/**
 * Generate a 2:1 sky with OpenAI in two steps: Estimate shows the cost, Approve confirms it, and
 * Generate sends one request. Nothing is billed until Generate. The key stays on the server.
 * Any change to the prompt or size clears the estimate, so an approval always matches the request.
 */
export function GenerateSkySection({ onGenerated }) {
  const { importTexture, updateTextureMeta } = useAssetBrowser();
  const [prompt, setPrompt] = useState('');
  const [size, setSize] = useState(SIZE_CHOICES[0].size);
  const [estimate, setEstimate] = useState(null);
  const [approved, setApproved] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  function changeRequest(next) {
    setEstimate(null);
    setApproved(false);
    if (next.prompt !== undefined) setPrompt(next.prompt);
    if (next.size !== undefined) setSize(next.size);
  }

  async function onEstimate() {
    setBusy(true);
    setMessage('Estimating…');
    try {
      const result = await estimateOpenAiImage({ prompt, size });
      setEstimate(result);
      setApproved(false);
      setMessage(
        `Estimated cost ${result.estimatedUsdLabel} for one ${result.size} image. This is an approximation; approve to continue.`,
      );
    } catch (err) {
      setEstimate(null);
      setMessage(`Could not estimate: ${err.message}`);
    } finally {
      setBusy(false);
    }
  }

  async function onGenerate() {
    if (!estimate || !approved) return;
    setBusy(true);
    setMessage('Generating… this sends one billed request.');
    const estimateId = estimate.estimateId;
    // The estimate is spent or expired after this call, so the approval is cleared either way.
    setEstimate(null);
    setApproved(false);
    let generated;
    try {
      generated = await generateOpenAiImage({ estimateId });
    } catch (err) {
      setBusy(false);
      setMessage(`Not generated: ${err.message}`);
      return;
    }
    try {
      const name = generatedSkyFileName();
      const file = pngBase64ToFile(generated.pngBase64, name);
      const asset = await importTexture(file, { name, folder: SKY_IMAGE_FOLDER, select: false, notify: false });
      await updateTextureMeta(asset.id, { skyImage: true });
      onGenerated?.(asset);
      setMessage(`Saved "${asset.name}" (${generated.width}×${generated.height}, 2:1) as a sky image.`);
    } catch (err) {
      setMessage(`Generated, but not saved: ${err.message}`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Collapsible title="Generate sky" storageKey="skyboxEditor.generate" defaultOpen={false}>
      <label className="bb-field">
        <span className="bb-field__label">Describe the sky</span>
        <textarea
          className="bb-input bb-ai-prompt"
          rows={3}
          value={prompt}
          maxLength={1000}
          disabled={busy}
          onChange={(e) => changeRequest({ prompt: e.target.value })}
        />
      </label>
      <label className="bb-field">
        <span className="bb-field__label">Size</span>
        <select
          className="bb-select"
          value={size}
          disabled={busy}
          onChange={(e) => changeRequest({ size: e.target.value })}
        >
          {SIZE_CHOICES.map((c) => (
            <option key={c.size} value={c.size}>{c.label}</option>
          ))}
        </select>
      </label>
      <div className="bb-skybox-editor__row-actions">
        <button
          type="button"
          className="bb-btn"
          disabled={busy || !prompt.trim()}
          onClick={() => void onEstimate()}
        >
          Estimate
        </button>
        <button
          type="button"
          className="bb-btn"
          disabled={busy || !estimate || approved}
          onClick={() => setApproved(true)}
        >
          Approve cost
        </button>
        <button
          type="button"
          className="bb-btn bb-btn--primary"
          disabled={busy || !estimate || !approved}
          onClick={() => void trackProjectWork('Sky image generation', onGenerate)}
        >
          Generate sky
        </button>
      </div>
      <p className="bb-muted">
        Costs are approximate until checked against OpenAI&apos;s image calculator. Nothing is billed until Generate.
        The result is saved as a sky image and set as this Skybox&apos;s image.
      </p>
      {message ? <p className="bb-muted" role="status">{message}</p> : null}
    </Collapsible>
  );
}
