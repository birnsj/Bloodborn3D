import { useCallback, useState } from 'react';
import { useLayout } from '../layout/LayoutContext.jsx';
import { AI_PROVIDERS, getAiProvider } from '../aiAssets/providers.js';
import { selectAiProvider } from '../aiAssets/aiAssetsUiStore.js';
import { openArtApplySeed } from '../openart/openArtUiStore.js';
import { tripoSetPrompt } from '../tripo/tripoUiStore.js';
import { setCanvasMessage } from './canvasStore.js';

const PROVIDER_KEY = 'bloodbound.canvas.generateProvider';

/** Providers that can take a text prompt from the whiteboard (no spend here). */
const CANVAS_GENERATE_PROVIDERS = AI_PROVIDERS.filter((p) => (
  p.id === 'openart'
  || p.id === 'comfyui'
  || p.id === 'tripo'
));

function loadProviderId() {
  try {
    const id = String(localStorage.getItem(PROVIDER_KEY) || '').trim();
    if (id && getAiProvider(id) && CANVAS_GENERATE_PROVIDERS.some((p) => p.id === id)) {
      return id;
    }
  } catch {
    /* ignore */
  }
  return 'openart';
}

/**
 * Compact prompt field + provider dropdown + Generate.
 * Seeds the chosen AI Assets provider and switches there — does not estimate or spend.
 */
export function CanvasPromptGenerate() {
  const { setWorkspace } = useLayout();
  const [prompt, setPrompt] = useState('');
  const [providerId, setProviderId] = useState(loadProviderId);
  const [busy, setBusy] = useState(false);

  const onProvider = (id) => {
    setProviderId(id);
    try {
      localStorage.setItem(PROVIDER_KEY, id);
    } catch {
      /* ignore */
    }
  };

  const onGenerate = useCallback(async () => {
    const text = String(prompt || '').trim();
    if (!text) {
      setCanvasMessage('Enter a prompt first.');
      return;
    }
    const provider = getAiProvider(providerId);
    if (!provider || provider.status === 'coming_soon') {
      setCanvasMessage(`${provider?.name || 'That provider'} is not available yet.`);
      return;
    }
    setBusy(true);
    setCanvasMessage(null);
    try {
      selectAiProvider(providerId);
      if (providerId === 'openart') {
        await openArtApplySeed({ prompt: text });
      } else if (providerId === 'tripo') {
        tripoSetPrompt(text);
      }
      await setWorkspace('ai');
    } catch (err) {
      setCanvasMessage(err?.message || 'Could not open generation.');
    } finally {
      setBusy(false);
    }
  }, [prompt, providerId, setWorkspace]);

  return (
    <div className="bb-canvas-prompt" role="group" aria-label="Generate from prompt">
      <input
        type="text"
        className="bb-canvas-prompt__input"
        value={prompt}
        placeholder="Prompt…"
        aria-label="Generation prompt"
        disabled={busy}
        onChange={(e) => setPrompt(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            void onGenerate();
          }
        }}
      />
      <select
        className="bb-canvas-select bb-canvas-prompt__provider"
        aria-label="Generation provider"
        value={providerId}
        disabled={busy}
        onChange={(e) => onProvider(e.target.value)}
      >
        {CANVAS_GENERATE_PROVIDERS.map((p) => (
          <option key={p.id} value={p.id} disabled={p.status === 'coming_soon'}>
            {p.name}{p.status === 'coming_soon' ? ' (soon)' : ''}
          </option>
        ))}
      </select>
      <button
        type="button"
        className="bb-canvas-btn bb-canvas-prompt__go"
        disabled={busy}
        title="Seed AI Assets with this prompt (estimate before spending)"
        onClick={() => void onGenerate()}
      >
        {busy ? '…' : 'Generate'}
      </button>
    </div>
  );
}
