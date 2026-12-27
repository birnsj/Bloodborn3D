import { useCallback, useEffect, useState } from 'react';
import { useAssetBrowser } from '../assets/AssetBrowserContext.jsx';
import { useEditorDialogs } from '../../ui/dialogs/EditorDialogContext.jsx';
import { helpProps } from '../../ui/hoverHelp/helpProps.js';
import { DraftSliderField } from '../details/draftSliderField.jsx';
import { FieldMemoryScope } from '../details/worldSettingFieldMemory.js';
import { formatAudioTime } from '../../ui/audioTime.js';
import { validateTrimRegion } from '../../ui/audioWav.js';
import { ElevenLabsAudioPreview } from './ElevenLabsAudioPreview.jsx';
import { ElevenLabsPanel } from './ElevenLabsPanel.jsx';
import {
  elevenLabsAlign,
  elevenLabsApplyTrim,
  elevenLabsImportAudio,
  elevenLabsPreviewUrl,
  elevenLabsSetAlignText,
  elevenLabsTranscribe,
  getElevenLabsUiState,
  subscribeElevenLabsUi,
} from './elevenLabsUiStore.js';
import { pickAiAssetDestination } from '../aiAssets/aiAssetDestinationPrompt.js';

/**
 * ElevenLabs Result Preview, grouped into panels: Preview (player + waveform), Trim (local clip
 * tools), Transcript & Align (STT / forced alignment), Import.
 * Tool chrome stays visible; actions enable once staging audio exists.
 */
export function ElevenLabsResults() {
  const [ui, setUi] = useState(() => getElevenLabsUiState());
  const { notify, setStatus, refreshRegistry, selectAsset } = useAssetBrowser();
  const { confirm } = useEditorDialogs();

  useEffect(() => subscribeElevenLabsUi(setUi), []);

  const previewUrl = elevenLabsPreviewUrl();
  const hasStaging = Boolean(ui.staging?.rel);
  const imported = ui.imported;
  const stagingKey = ui.staging?.rel || 'empty';
  const words = Array.isArray(ui.alignment?.words) ? ui.alignment.words : [];
  const toolsBusy = ui.busy || !hasStaging;

  const onTranscribe = useCallback(async () => {
    if (!hasStaging) return;
    const ok = await confirm(
      'Spend ~5 ElevenLabs credits (proxy) to transcribe this staging clip?\n\n'
      + 'Verify against ElevenLabs billing. This cannot be undone and will not auto-retry.',
      {
        title: 'Approve transcription',
        confirmLabel: 'Spend ~5 credits',
        cancelLabel: 'Cancel',
        tone: 'warning',
      },
    );
    if (!ok) {
      setStatus('ElevenLabs transcription cancelled');
      return;
    }
    try {
      setStatus('ElevenLabs transcription…');
      const result = await elevenLabsTranscribe({ confirmSpend: true });
      setStatus('Transcription complete');
      if (result?.text) notify(`Transcript: ${result.text.slice(0, 80)}${result.text.length > 80 ? '…' : ''}`);
    } catch (err) {
      notify(err.message || String(err));
    }
  }, [confirm, hasStaging, notify, setStatus]);

  const onAlign = useCallback(async () => {
    if (!hasStaging) return;
    const text = String(ui.alignText || '').trim();
    if (!text) {
      notify('Enter alignment text (or Transcribe first)');
      return;
    }
    const ok = await confirm(
      'Spend ~3 ElevenLabs credits (proxy) to force-align this clip?\n\n'
      + `Text length: ${text.length} characters.\n`
      + 'Verify against ElevenLabs billing. This cannot be undone and will not auto-retry.',
      {
        title: 'Approve forced alignment',
        confirmLabel: 'Spend ~3 credits',
        cancelLabel: 'Cancel',
        tone: 'warning',
      },
    );
    if (!ok) {
      setStatus('ElevenLabs alignment cancelled');
      return;
    }
    try {
      setStatus('ElevenLabs forced alignment…');
      await elevenLabsAlign({ confirmSpend: true, text });
      setStatus('Alignment complete');
    } catch (err) {
      notify(err.message || String(err));
    }
  }, [confirm, hasStaging, notify, setStatus, ui.alignText]);

  return (
    <div className="bb-ai-results bb-elevenlabs-results">
      {!hasStaging && (
        <p className="bb-ai-controls__hint">
          Generate (or complete a run) to load staging audio here, then trim locally
          or use Transcribe / Align before Import to Sounds/.
        </p>
      )}

      {ui.busy && (ui.phase === 'submitting' || ui.phase === 'running') && (
        <p className="bb-ai-controls__hint">Generating…</p>
      )}

      <div className="bb-elevenlabs-panels">
        {/* Renders the Preview and Trim panels; they share In/Out marks and playhead state. */}
        <ElevenLabsStagingTools
          key={stagingKey}
          previewUrl={hasStaging ? previewUrl : null}
          busy={toolsBusy}
          hasStaging={hasStaging}
          notify={notify}
          setStatus={setStatus}
        />

        <ElevenLabsPanel title="Transcript & Align">
          <div className="bb-elevenlabs-tools" role="toolbar" aria-label="ElevenLabs tools">
            <button
              type="button"
              className="bb-btn"
              disabled={toolsBusy}
              onClick={onTranscribe}
              {...helpProps('ai.elevenlabs.transcribe')}
            >
              Transcribe…
            </button>
            <button
              type="button"
              className="bb-btn"
              disabled={toolsBusy}
              onClick={onAlign}
              {...helpProps('ai.elevenlabs.align')}
            >
              Align…
            </button>
          </div>

          <label className="bb-field" {...helpProps('ai.elevenlabs.alignText')}>
            <span className="bb-field-caption">Alignment text</span>
            <textarea
              className="bb-input bb-elevenlabs__align-text"
              rows={4}
              value={ui.alignText || ''}
              disabled={ui.busy}
              placeholder="Transcript to align (auto-filled from Transcribe when available)"
              onChange={(e) => elevenLabsSetAlignText(e.target.value)}
            />
          </label>

          {ui.transcript && (
            <div className="bb-elevenlabs-transcript" role="region" aria-label="Transcript">
              {ui.transcript}
            </div>
          )}

          {words.length > 0 && (
            <div className="bb-elevenlabs-timings" role="region" aria-label="Word timings">
              <table>
                <thead>
                  <tr>
                    <th>Word</th>
                    <th>Start</th>
                    <th>End</th>
                  </tr>
                </thead>
                <tbody>
                  {words.slice(0, 200).map((w, i) => (
                    // eslint-disable-next-line react/no-array-index-key
                    <tr key={`${w.text}-${i}`}>
                      <td>{w.text}</td>
                      <td>{w.start == null ? '—' : formatAudioTime(Number(w.start) > 1000 ? Number(w.start) / 1000 : Number(w.start))}</td>
                      <td>{w.end == null ? '—' : formatAudioTime(Number(w.end) > 1000 ? Number(w.end) / 1000 : Number(w.end))}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </ElevenLabsPanel>

        <ElevenLabsPanel title="Import" wide>
          <div className="bb-ai-controls__action-row">
            <button
              type="button"
              className="bb-btn bb-btn--primary"
              disabled={toolsBusy}
              onClick={() => {
                pickAiAssetDestination({
                  title: 'Import audio',
                  kindRoot: 'Project Content/Sounds',
                  packageName: ui.formValues?.text?.slice?.(0, 40) || 'ElevenLabs',
                }).then((dest) => {
                  if (!dest) return null;
                  return elevenLabsImportAudio(null, { folder: dest.primaryFolder });
                })
                  .then(async (res) => {
                    if (!res) return;
                    setStatus(`Imported ${res.asset?.name || 'audio'}`);
                    await refreshRegistry?.();
                    if (res.asset?.id) selectAsset?.(res.asset.id);
                  })
                  .catch((err) => notify(err.message || String(err)));
              }}
              {...helpProps('ai.elevenlabs.import')}
            >
              Import to Sounds
            </button>
          </div>
          {ui.staging?.rel && (
            <p className="bb-ai-controls__hint">
              Staging: {ui.staging.rel}
            </p>
          )}
          {imported && (
            <p className="bb-ai-controls__hint">
              Imported as <strong>{imported.name}</strong>
              {imported.id ? ` (${imported.id})` : ''}
            </p>
          )}
        </ElevenLabsPanel>
      </div>

      {ui.error && ui.phase === 'failed' && !hasStaging && (
        <p className="bb-ai-controls__error" role="alert">{ui.error}</p>
      )}
      {ui.error && hasStaging && (
        <p className="bb-ai-controls__error" role="alert">{ui.error}</p>
      )}
    </div>
  );
}

/** Remounted via `key={stagingKey}` so In/Out reset without setState-in-effect. */
function ElevenLabsStagingTools({ previewUrl, busy, hasStaging, notify, setStatus }) {
  const [currentSec, setCurrentSec] = useState(0);
  const [durationSec, setDurationSec] = useState(0);
  const [inSec, setInSec] = useState(null);
  const [outSec, setOutSec] = useState(null);
  const [fadeInMs, setFadeInMs] = useState('0');
  const [fadeOutMs, setFadeOutMs] = useState('0');

  const regionOk = validateTrimRegion(
    inSec ?? 0,
    outSec ?? 0,
    durationSec || (outSec ?? 0),
  ).ok && inSec != null && outSec != null;

  const onApplyTrim = useCallback(async () => {
    if (!hasStaging) return;
    try {
      await elevenLabsApplyTrim({
        startSec: inSec,
        endSec: outSec,
        fadeInMs: Number(fadeInMs) || 0,
        fadeOutMs: Number(fadeOutMs) || 0,
        durationSec,
      });
      setInSec(null);
      setOutSec(null);
      setStatus('ElevenLabs trim applied to staging');
    } catch (err) {
      notify(err.message || String(err));
    }
  }, [durationSec, fadeInMs, fadeOutMs, hasStaging, inSec, notify, outSec, setStatus]);

  return (
    <>
      <ElevenLabsPanel title="Preview" wide>
        <ElevenLabsAudioPreview
          src={previewUrl}
          inSec={inSec}
          outSec={outSec}
          onTimeChange={setCurrentSec}
          onDurationChange={setDurationSec}
        />
      </ElevenLabsPanel>

      <ElevenLabsPanel title="Trim">
        <div className="bb-elevenlabs-tools" role="toolbar" aria-label="Clip tools">
          <button
            type="button"
            className="bb-btn"
            disabled={busy}
            onClick={() => setInSec(currentSec)}
            {...helpProps('ai.elevenlabs.setIn')}
          >
            Set In
          </button>
          <button
            type="button"
            className="bb-btn"
            disabled={busy}
            onClick={() => setOutSec(currentSec)}
            {...helpProps('ai.elevenlabs.setOut')}
          >
            Set Out
          </button>
          <button
            type="button"
            className="bb-btn"
            disabled={busy || !regionOk}
            onClick={onApplyTrim}
            {...helpProps('ai.elevenlabs.applyTrim')}
          >
            Apply Trim
          </button>
          <button
            type="button"
            className="bb-btn bb-btn--ghost"
            disabled={busy || (inSec == null && outSec == null)}
            onClick={() => { setInSec(null); setOutSec(null); }}
            {...helpProps('ai.elevenlabs.resetRegion')}
          >
            Reset Region
          </button>
        </div>
        {/* A new sound starts with no Undo value or Lock from the last one. */}
        <FieldMemoryScope owner={`sound:${previewUrl}`}>
          <div className="bb-elevenlabs-fades">
            <DraftSliderField
              label="Fade in (ms)"
              helpId="ai.elevenlabs.fadeIn"
              fieldKey="elevenlabs.fadeIn"
              labelClassName="bb-field-caption"
              min={0}
              max={500}
              step={10}
              value={Number(fadeInMs) || 0}
              disabled={busy}
              onChange={(n) => setFadeInMs(n)}
            />
            <DraftSliderField
              label="Fade out (ms)"
              helpId="ai.elevenlabs.fadeOut"
              fieldKey="elevenlabs.fadeOut"
              labelClassName="bb-field-caption"
              min={0}
              max={500}
              step={10}
              value={Number(fadeOutMs) || 0}
              disabled={busy}
              onChange={(n) => setFadeOutMs(n)}
            />
          </div>
        </FieldMemoryScope>
      </ElevenLabsPanel>
    </>
  );
}
