import { useEffect, useState } from 'react';
import { Collapsible } from '../../ui/Collapsible.jsx';
import { helpProps } from '../../ui/hoverHelp/helpProps.js';
import { loadAiAuthoringPrefs } from '../aiAuthoring/aiAuthoringPrefs.js';
import {
  blobToVisionImage,
  promptForGenerationHandoff,
  resolveOriginalPrompt,
  resolveReversePromptProvider,
  reversePromptFromVisionImage,
  reversePromptProviders,
} from './imageEditPrompt.js';

/**
 * Original prompt (when known from Project Art / OpenArt) + Reverse prompt via the
 * Settings vision provider. Parent remounts this on each open (`ImageEditSession` key),
 * so local reverse text starts empty.
 */
export function ImageEditPromptSection({
  source,
  ready,
  busy,
  onBusy,
  onMessage,
  getPictureFile,
  onWorkingPrompt,
}) {
  const original = resolveOriginalPrompt(source);
  const [reverseText, setReverseText] = useState('');
  const [running, setRunning] = useState(false);
  const providers = reversePromptProviders();
  const [provider, setProvider] = useState(() => resolveReversePromptProvider(loadAiAuthoringPrefs().provider));

  useEffect(() => {
    onWorkingPrompt?.(promptForGenerationHandoff(source, reverseText));
  }, [source, reverseText, onWorkingPrompt]);

  const runReverse = async () => {
    if (!ready || busy || running) return;
    setRunning(true);
    onBusy?.(true);
    onMessage?.({ ok: true, text: 'Reverse prompting…' });
    try {
      const file = typeof getPictureFile === 'function' ? await getPictureFile() : null;
      if (!file) throw new Error('That file is not a usable image for reverse prompt');
      const reply = await reversePromptFromVisionImage(await blobToVisionImage(file), { provider });
      setReverseText(reply);
      onMessage?.({ ok: true, text: 'Reverse prompt ready.' });
    } catch (err) {
      onMessage?.({ ok: false, text: String(err?.message || err || 'Reverse prompt failed') });
    } finally {
      setRunning(false);
      onBusy?.(false);
    }
  };

  const copyText = async (text) => {
    const value = String(text || '').trim();
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      onMessage?.({ ok: true, text: 'Copied to clipboard.' });
    } catch {
      onMessage?.({ ok: false, text: 'Could not copy to clipboard.' });
    }
  };

  const locked = !ready || busy || running;

  return (
    <Collapsible title="Prompt" storageKey="imageEditor.prompt" defaultOpen>
      <div className="bb-ie__group">
        <div className="bb-ie__prompt-block">
          <span className="bb-field-caption">Original prompt</span>
          {original ? (
            <>
              <pre className="bb-ie__prompt-original">{original}</pre>
              <button
                type="button"
                className="bb-ie__btn"
                disabled={!original}
                onClick={() => void copyText(original)}
              >
                Copy original
              </button>
            </>
          ) : (
            <p className="bb-ie__hint bb-muted">
              Unknown — this picture has no saved generation prompt. Generated assets keep their prompt until deleted.
            </p>
          )}
        </div>

        <div className="bb-ie__prompt-block">
          <span className="bb-field-caption">Reverse prompt</span>
          <label className="bb-ie__row">
            <span className="bb-field-caption">Reverse with</span>
            <select
              className="bb-ie__select"
              value={provider}
              disabled={locked}
              onChange={(e) => setProvider(e.target.value)}
              {...helpProps('imageEdit.reverseProvider')}
            >
              {providers.map((row) => (
                <option key={row.id} value={row.id}>{row.label}</option>
              ))}
            </select>
          </label>
          <textarea
            className="bb-ie__prompt-area bb-ai-prompt"
            rows={5}
            value={reverseText}
            onChange={(e) => setReverseText(e.target.value)}
            placeholder="Run Reverse prompt to describe this image as a generation prompt…"
            disabled={running}
          />
          <div className="bb-ie__row">
            <button
              type="button"
              className="bb-ie__btn bb-ie__btn--primary"
              disabled={locked}
              onClick={() => void runReverse()}
              {...helpProps('imageEdit.reversePrompt')}
            >
              {running ? 'Working…' : 'Reverse prompt'}
            </button>
            <button
              type="button"
              className="bb-ie__btn"
              disabled={!reverseText.trim()}
              onClick={() => void copyText(reverseText)}
            >
              Copy
            </button>
          </div>
          <p className="bb-ie__hint bb-muted">
            Uses OpenAI or a local vision model. The Reverse prompt click is the spend confirm.
            Send to OpenArt, Meshy, or Tripo carries this prompt, or the original prompt when Reverse is empty.
          </p>
        </div>
      </div>
    </Collapsible>
  );
}
