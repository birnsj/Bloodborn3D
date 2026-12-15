import { useState } from 'react';
import { Collapsible } from '../../ui/Collapsible.jsx';
import { resolveOriginalPrompt, reversePromptFromImageUrl } from './imageEditPrompt.js';

/**
 * Original prompt (when known from Project Art / OpenArt) + Reverse prompt via OpenAI vision.
 * Parent remounts this on each open (`ImageEditSession` key), so local reverse text starts empty.
 */
export function ImageEditPromptSection({ source, ready, busy, onBusy, onMessage }) {
  const original = resolveOriginalPrompt(source);
  const [reverseText, setReverseText] = useState('');
  const [running, setRunning] = useState(false);

  const runReverse = async () => {
    if (!source?.url || !ready || busy || running) return;
    setRunning(true);
    onBusy?.(true);
    onMessage?.({ ok: true, text: 'Reverse prompting…' });
    try {
      const reply = await reversePromptFromImageUrl(source.url);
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
          <textarea
            className="bb-ie__prompt-area"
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
              disabled={locked || !source?.url}
              onClick={() => void runReverse()}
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
            Uses OpenAI vision (Settings). The Generate click is the spend confirm.
          </p>
        </div>
      </div>
    </Collapsible>
  );
}
