import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAssetBrowser } from '../assets/AssetBrowserContext.jsx';
import { useEditorDialogs } from '../../ui/dialogs/EditorDialogContext.jsx';
import { helpProps, tutorialProps } from '../../ui/hoverHelp/helpProps.js';
import { Collapsible } from '../../ui/Collapsible.jsx';
import { OptionalScrubField } from '../../ui/OptionalScrubField.jsx';
import {
  ELEVENLABS_MODE_OPTIONS,
  ELEVENLABS_MODES,
  isFileSourceMode,
  modelsForMode,
  outputFormatsForMode,
  summarizeElevenLabsSettings,
} from '../../providers/elevenlabs/elevenLabsModels.js';
import {
  elevenLabsAddDialogueLine,
  elevenLabsCanEstimateLocally,
  elevenLabsClearSource,
  elevenLabsEstimate,
  elevenLabsGenerate,
  elevenLabsLocalCreditEstimate,
  elevenLabsLogin,
  elevenLabsRefreshStatus,
  elevenLabsRemoveDialogueLine,
  elevenLabsSetDialogueLine,
  elevenLabsSetFormValue,
  elevenLabsSetMode,
  elevenLabsStageFromAsset,
  elevenLabsUploadSourceFile,
  getElevenLabsUiState,
  subscribeElevenLabsUi,
} from './elevenLabsUiStore.js';

/**
 * ElevenLabs Sound Generation controls — Meshy/OpenArt chrome + Speech/Music/SFX/Dialogue/STS/Isolation.
 */
export function ElevenLabsControls() {
  const [ui, setUi] = useState(() => getElevenLabsUiState());
  const { notify, setStatus, registry } = useAssetBrowser();
  const { confirm } = useEditorDialogs();
  const connectedRef = useRef(false);
  const fileInputRef = useRef(null);

  useEffect(() => subscribeElevenLabsUi(setUi), []);

  useEffect(() => {
    if (connectedRef.current) return undefined;
    connectedRef.current = true;
    elevenLabsRefreshStatus().catch(() => {});
    return undefined;
  }, []);

  const form = ui.formValues || {};
  const mode = ELEVENLABS_MODES.includes(form.mode) ? form.mode : 'speech';
  const modelOptions = useMemo(() => modelsForMode(mode), [mode]);
  const formatOptions = useMemo(() => outputFormatsForMode(mode), [mode]);
  const proxyCredits = ui.estimate?.proxyCredits ?? elevenLabsLocalCreditEstimate();
  const statusOk = Boolean(ui.status?.ok);
  const cliMissing = ui.errorCode === 'CLI_MISSING'
    || ui.status?.code === 'CLI_MISSING'
    || ui.status?.cli?.ok === false;
  const cliInstalled = !cliMissing;

  const soundAssets = useMemo(() => {
    const assets = Array.isArray(registry?.assets) ? registry.assets : [];
    return assets
      .filter((a) => a && a.kind === 'audio')
      .slice()
      .sort((a, b) => String(a.name || '').localeCompare(String(b.name || '')));
  }, [registry]);

  const statusLabel = useMemo(() => {
    if (cliMissing || ui.status?.code === 'CLI_MISSING') return 'CLI missing';
    if (ui.errorCode === 'AUTH_FAILED' || ui.status?.code === 'AUTH_FAILED') return 'Not authenticated';
    if (ui.phase === 'connecting') return 'Connecting…';
    if (statusOk) return 'Connected';
    if (ui.phase === 'failed' && ui.error) return 'Error';
    return 'Sign in required';
  }, [cliMissing, ui.errorCode, ui.status?.code, ui.phase, statusOk, ui.error]);

  const canEstimate = statusOk && !ui.busy && elevenLabsCanEstimateLocally();
  const canGenerate = canEstimate
    && (ui.phase === 'estimated' || ui.phase === 'ready' || ui.phase === 'completed' || ui.phase === 'failed');

  const setField = useCallback((key, value) => {
    elevenLabsSetFormValue(key, value);
  }, []);

  const onEstimate = useCallback(async () => {
    try {
      const estimate = await elevenLabsEstimate();
      if (estimate) {
        setStatus(`ElevenLabs estimate: ~${estimate.proxyCredits ?? '?'} proxy credits`);
      }
    } catch (err) {
      notify(err.message || String(err));
    }
  }, [notify, setStatus]);

  const onGenerate = useCallback(async () => {
    if (!ui.estimate) {
      try {
        await elevenLabsEstimate();
      } catch (err) {
        notify(err.message || String(err));
        return;
      }
    }
    const latest = getElevenLabsUiState();
    const credits = latest.estimate?.proxyCredits ?? proxyCredits;
    const summary = summarizeElevenLabsSettings(latest.formValues).join('\n');
    const ok = await confirm(
      `Spend ~${credits ?? '?'} ElevenLabs credits (proxy estimate)?\n\n`
      + `${summary}\n\n`
      + 'Cost figures are a proxy until verified against ElevenLabs billing.\n'
      + 'This cannot be undone and will not auto-retry.',
      {
        title: 'Approve ElevenLabs spend',
        confirmLabel: `Spend ~${credits ?? '?'} credits`,
        cancelLabel: 'Cancel',
        tone: 'warning',
      },
    );
    if (!ok) {
      setStatus('ElevenLabs generation cancelled');
      return;
    }
    try {
      setStatus('ElevenLabs generation submitted…');
      await elevenLabsGenerate({ confirmSpend: true });
      setStatus('ElevenLabs generation complete');
    } catch (err) {
      notify(err.message || String(err));
    }
  }, [confirm, notify, proxyCredits, setStatus, ui.estimate]);

  const onPickSourceFile = useCallback(async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      await elevenLabsUploadSourceFile(file);
      setStatus(`ElevenLabs source staged: ${file.name}`);
    } catch (err) {
      notify(err.message || String(err));
    }
  }, [notify, setStatus]);

  const onStageFromSounds = useCallback(async (assetId) => {
    if (!assetId) {
      elevenLabsClearSource();
      return;
    }
    const entry = soundAssets.find((a) => a.id === assetId);
    try {
      await elevenLabsStageFromAsset(assetId, entry?.name || '');
      setStatus(`ElevenLabs source from Sounds: ${entry?.name || assetId}`);
    } catch (err) {
      notify(err.message || String(err));
    }
  }, [notify, setStatus, soundAssets]);

  const accountEmail = ui.status?.account?.email || null;
  const dialogueLines = Array.isArray(form.dialogueLines) ? form.dialogueLines : [];
  const showModelFormat = mode !== 'isolation';
  const showAdvanced = mode === 'speech' || mode === 'dialogue' || mode === 'sts' || mode === 'music';

  return (
    <div className="bb-meshy-controls bb-elevenlabs-controls" {...tutorialProps('ai.provider.elevenlabs')}>
      <div className="bb-meshy-controls__scroll">
        <div className="bb-openart__status-row">
          <span className={`bb-openart__pill${statusOk ? ' is-ok' : ' is-bad'}`}>
            <span className="bb-openart__pill-dot" aria-hidden />
            {statusLabel}
          </span>
          <span className="bb-muted">
            {accountEmail || '—'}
          </span>
          {!statusOk && (
            <button
              type="button"
              className="bb-btn"
              disabled={ui.busy}
              onClick={() => {
                if (!cliInstalled) {
                  notify(
                    'ElevenLabs CLI is not installed. Run: npm install -g @elevenlabs/cli, '
                    + 'then Sign in again.',
                  );
                  return;
                }
                elevenLabsLogin()
                  .then(() => setStatus('ElevenLabs signed in'))
                  .catch((err) => notify(err.message));
              }}
              {...helpProps('ai.elevenlabs.login')}
            >
              Sign in
            </button>
          )}
          <button
            type="button"
            className="bb-btn bb-btn--ghost"
            disabled={ui.busy}
            onClick={() => elevenLabsRefreshStatus().catch((err) => notify(err.message))}
            {...helpProps('ai.elevenlabs.refresh')}
          >
            Refresh
          </button>
        </div>

        {ui.error && (
          <div className="bb-openart__error" role="alert">
            {ui.errorCode ? `[${ui.errorCode}] ` : ''}{ui.error}
          </div>
        )}

        <div className="bb-meshy-controls__settings">
          <span className="bb-field-caption">Generation settings</span>

          <label className="bb-field" {...helpProps('ai.elevenlabs.mode')}>
            <span className="bb-field-caption">Mode</span>
            <select
              className="bb-select"
              value={mode}
              disabled={ui.busy}
              onChange={(e) => elevenLabsSetMode(e.target.value)}
            >
              {ELEVENLABS_MODE_OPTIONS.map((m) => (
                <option key={m.id} value={m.id}>{m.label}</option>
              ))}
            </select>
          </label>

          {mode === 'speech' && (
            <>
              <label className="bb-field" {...helpProps('ai.elevenlabs.speechText')}>
                <span className="bb-field-caption">Speech text</span>
                <textarea
                  className="bb-input bb-elevenlabs__speech-text"
                  rows={10}
                  value={form.text || ''}
                  disabled={ui.busy || !statusOk}
                  onChange={(e) => setField('text', e.target.value)}
                  placeholder="What should the voice say?"
                />
              </label>
              <label className="bb-field" {...helpProps('ai.elevenlabs.voice')}>
                <span className="bb-field-caption">Voice</span>
                <select
                  className="bb-select"
                  value={form.voiceId || ''}
                  disabled={ui.busy || !statusOk}
                  onChange={(e) => setField('voiceId', e.target.value)}
                >
                  <option value="">Default (say CLI)</option>
                  {ui.voices.map((v) => (
                    <option key={v.id} value={v.id}>{v.name}</option>
                  ))}
                </select>
              </label>
              <p className="bb-muted">
                Pick a voice to use full text-to-speech settings (model, format, voice tuning).
                Leave Default for a quick `say` run with account defaults.
              </p>
            </>
          )}

          {(mode === 'music' || mode === 'sfx') && (
            <label className="bb-field" {...helpProps('ai.elevenlabs.prompt')}>
              <span className="bb-field-caption">
                {mode === 'music' ? 'Music prompt' : 'Sound-effect prompt'}
              </span>
              <textarea
                className="bb-input"
                rows={10}
                value={form.prompt || ''}
                disabled={ui.busy || !statusOk}
                onChange={(e) => setField('prompt', e.target.value)}
                placeholder={mode === 'music'
                  ? 'Describe the music…'
                  : 'Describe the sound effect…'}
              />
            </label>
          )}

          {mode === 'dialogue' && (
            <div className="bb-elevenlabs-dialogue">
              <span className="bb-field-caption">Dialogue lines</span>
              {dialogueLines.map((line, index) => (
                <div key={`dlg-${index}`} className="bb-elevenlabs-dialogue__line">
                  <label className="bb-field" {...helpProps('ai.elevenlabs.dialogue')}>
                    <span className="bb-field-caption">Line {index + 1}</span>
                    <textarea
                      className="bb-input"
                      rows={4}
                      value={line.text || ''}
                      disabled={ui.busy || !statusOk}
                      onChange={(e) => elevenLabsSetDialogueLine(index, { text: e.target.value })}
                      placeholder="What this speaker says…"
                    />
                  </label>
                  <div className="bb-openart__compact-row">
                    <label className="bb-field" {...helpProps('ai.elevenlabs.voice')}>
                      <span className="bb-field-caption">Voice</span>
                      <select
                        className="bb-select"
                        value={line.voiceId || ''}
                        disabled={ui.busy || !statusOk}
                        onChange={(e) => elevenLabsSetDialogueLine(index, { voiceId: e.target.value })}
                      >
                        <option value="">Select voice…</option>
                        {ui.voices.map((v) => (
                          <option key={v.id} value={v.id}>{v.name}</option>
                        ))}
                      </select>
                    </label>
                    <button
                      type="button"
                      className="bb-btn bb-btn--ghost"
                      disabled={ui.busy || dialogueLines.length <= 1}
                      onClick={() => elevenLabsRemoveDialogueLine(index)}
                    >
                      Remove
                    </button>
                  </div>
                </div>
              ))}
              <button
                type="button"
                className="bb-btn"
                disabled={ui.busy || !statusOk}
                onClick={() => elevenLabsAddDialogueLine()}
              >
                Add line
              </button>
              <p className="bb-muted">Up to 10 unique voices. Total text should stay within ElevenLabs limits.</p>
            </div>
          )}

          {isFileSourceMode(mode) && (
            <div className="bb-elevenlabs-source">
              <span className="bb-field-caption">Source audio</span>
              <div className="bb-openart__compact-row">
                <button
                  type="button"
                  className="bb-btn"
                  disabled={ui.busy || !statusOk}
                  onClick={() => fileInputRef.current?.click()}
                  {...helpProps('ai.elevenlabs.source')}
                >
                  Import…
                </button>
                <button
                  type="button"
                  className="bb-btn bb-btn--ghost"
                  disabled={ui.busy || !form.sourceStagingRel}
                  onClick={() => elevenLabsClearSource()}
                >
                  Clear
                </button>
              </div>
              <input
                ref={fileInputRef}
                type="file"
                accept="audio/*,.mp3,.wav,.ogg,.m4a,.flac"
                hidden
                onChange={onPickSourceFile}
              />
              <label className="bb-field" {...helpProps('ai.elevenlabs.source')}>
                <span className="bb-field-caption">From Sounds…</span>
                <select
                  className="bb-select"
                  value={form.sourceAssetId || ''}
                  disabled={ui.busy || !statusOk}
                  onChange={(e) => onStageFromSounds(e.target.value)}
                >
                  <option value="">Select Sounds asset…</option>
                  {soundAssets.map((a) => (
                    <option key={a.id} value={a.id}>{a.name || a.id}</option>
                  ))}
                </select>
              </label>
              <p className="bb-muted">
                {form.sourceStagingRel
                  ? `Staged: ${form.sourceLabel || form.sourceStagingRel}`
                  : 'Import a local file or pick an existing Sounds/ clip.'}
              </p>
            </div>
          )}

          {mode === 'sts' && (
            <>
              <label className="bb-field" {...helpProps('ai.elevenlabs.voice')}>
                <span className="bb-field-caption">Target voice</span>
                <select
                  className="bb-select"
                  value={form.voiceId || ''}
                  disabled={ui.busy || !statusOk}
                  onChange={(e) => setField('voiceId', e.target.value)}
                >
                  <option value="">Select voice…</option>
                  {ui.voices.map((v) => (
                    <option key={v.id} value={v.id}>{v.name}</option>
                  ))}
                </select>
              </label>
              <label className="bb-field bb-field--row" {...helpProps('ai.elevenlabs.removeNoise')}>
                <input
                  type="checkbox"
                  checked={Boolean(form.removeBackgroundNoise)}
                  disabled={ui.busy || !statusOk}
                  onChange={(e) => setField('removeBackgroundNoise', e.target.checked)}
                />
                <span className="bb-field-caption">Remove background noise</span>
              </label>
            </>
          )}

          {showModelFormat && (
            <div className="bb-openart__compact-row">
              <label className="bb-field">
                <span className="bb-field-caption">Model</span>
                <select
                  className="bb-select"
                  value={form.model || ''}
                  disabled={ui.busy || !statusOk}
                  onChange={(e) => setField('model', e.target.value)}
                >
                  {modelOptions.map((m) => (
                    <option key={m.id || 'default'} value={m.id}>{m.label}</option>
                  ))}
                </select>
              </label>
              <label className="bb-field">
                <span className="bb-field-caption">Output format</span>
                <select
                  className="bb-select"
                  value={form.outputFormat || ''}
                  disabled={ui.busy || !statusOk}
                  onChange={(e) => setField('outputFormat', e.target.value)}
                >
                  {formatOptions.map((f) => (
                    <option key={f.id || 'default'} value={f.id}>{f.label}</option>
                  ))}
                </select>
              </label>
            </div>
          )}

          {(mode === 'music' || mode === 'sfx') && (
            <label className="bb-field" {...helpProps('ai.elevenlabs.duration')}>
              <span className="bb-field-caption">Duration (seconds, optional)</span>
              <OptionalScrubField
                aria-label="Duration (seconds)"
                min={mode === 'music' ? 3 : 0.5}
                max={mode === 'music' ? 600 : 30}
                step={mode === 'music' ? 1 : 0.5}
                startAt={mode === 'music' ? 30 : 5}
                value={form.durationSeconds}
                disabled={ui.busy || !statusOk}
                onChange={(v) => setField('durationSeconds', v)}
              />
            </label>
          )}

          {mode === 'music' && (
            <label className="bb-field bb-field--row">
              <input
                type="checkbox"
                checked={Boolean(form.forceInstrumental)}
                disabled={ui.busy || !statusOk}
                onChange={(e) => setField('forceInstrumental', e.target.checked)}
              />
              <span className="bb-field-caption">Force instrumental</span>
            </label>
          )}

          {mode === 'sfx' && (
            <>
              <label className="bb-field bb-field--row">
                <input
                  type="checkbox"
                  checked={Boolean(form.loop)}
                  disabled={ui.busy || !statusOk}
                  onChange={(e) => setField('loop', e.target.checked)}
                />
                <span className="bb-field-caption">Loop smoothly</span>
              </label>
              <label className="bb-field" {...helpProps('ai.elevenlabs.promptInfluence')}>
                <span className="bb-field-caption">Prompt influence (0–1, optional)</span>
                <OptionalScrubField
                  aria-label="Prompt influence"
                  min={0}
                  max={1}
                  step={0.05}
                  startAt={0.3}
                  value={form.promptInfluence}
                  disabled={ui.busy || !statusOk}
                  onChange={(v) => setField('promptInfluence', v)}
                />
              </label>
            </>
          )}

          {showAdvanced && (
            <Collapsible title="Advanced" storageKey="elevenlabs.advanced" defaultOpen={false}>
              {mode === 'speech' && (
                <>
                  <label className="bb-field">
                    <span className="bb-field-caption">Language code</span>
                    <input
                      className="bb-input"
                      value={form.languageCode || ''}
                      disabled={ui.busy || !statusOk || !form.voiceId}
                      placeholder="e.g. en"
                      onChange={(e) => setField('languageCode', e.target.value)}
                    />
                  </label>
                  <div className="bb-openart__compact-row">
                    <label className="bb-field" {...helpProps('ai.elevenlabs.stability')}>
                      <span className="bb-field-caption">Stability</span>
                      <OptionalScrubField
                        aria-label="Stability"
                        min={0}
                        max={1}
                        step={0.05}
                        startAt={0.5}
                        value={form.stability}
                        disabled={ui.busy || !statusOk || !form.voiceId}
                        onChange={(v) => setField('stability', v)}
                      />
                    </label>
                    <label className="bb-field" {...helpProps('ai.elevenlabs.similarity')}>
                      <span className="bb-field-caption">Similarity</span>
                      <OptionalScrubField
                        aria-label="Similarity"
                        min={0}
                        max={1}
                        step={0.05}
                        startAt={0.75}
                        value={form.similarityBoost}
                        disabled={ui.busy || !statusOk || !form.voiceId}
                        onChange={(v) => setField('similarityBoost', v)}
                      />
                    </label>
                  </div>
                  <div className="bb-openart__compact-row">
                    <label className="bb-field" {...helpProps('ai.elevenlabs.style')}>
                      <span className="bb-field-caption">Style</span>
                      <OptionalScrubField
                        aria-label="Style"
                        min={0}
                        max={1}
                        step={0.05}
                        startAt={0}
                        value={form.style}
                        disabled={ui.busy || !statusOk || !form.voiceId}
                        onChange={(v) => setField('style', v)}
                      />
                    </label>
                    <label className="bb-field" {...helpProps('ai.elevenlabs.speed')}>
                      <span className="bb-field-caption">Speed</span>
                      <OptionalScrubField
                        aria-label="Speed"
                        min={0.5}
                        max={2}
                        step={0.05}
                        startAt={1}
                        value={form.speed}
                        disabled={ui.busy || !statusOk || !form.voiceId}
                        onChange={(v) => setField('speed', v)}
                      />
                    </label>
                  </div>
                </>
              )}
              {(mode === 'dialogue' || mode === 'sts') && (
                <label className="bb-field">
                  <span className="bb-field-caption">Language code</span>
                  <input
                    className="bb-input"
                    value={form.languageCode || ''}
                    disabled={ui.busy || !statusOk || mode === 'sts'}
                    placeholder="e.g. en"
                    onChange={(e) => setField('languageCode', e.target.value)}
                  />
                </label>
              )}
              {(mode === 'speech' || mode === 'music' || mode === 'dialogue' || mode === 'sts') && (
                <label className="bb-field" {...helpProps('ai.elevenlabs.seed')}>
                  <span className="bb-field-caption">Seed (optional)</span>
                  <OptionalScrubField
                    aria-label="Seed"
                    min={0}
                    max={4294967295}
                    step={1}
                    startAt={0}
                    unsetLabel="random"
                    value={form.seed}
                    disabled={ui.busy || !statusOk || (mode === 'speech' && !form.voiceId)}
                    onChange={(v) => setField('seed', v)}
                  />
                </label>
              )}
              {mode === 'speech' && (
                <p className="bb-muted">
                  Advanced speech fields require a selected Voice (text-to-speech convert).
                </p>
              )}
            </Collapsible>
          )}

          <p className="bb-muted">
            Estimated cost:
            {' '}
            <strong>~{proxyCredits}</strong>
            {' '}
            proxy credits
            {ui.estimate?.proxyCredits != null && ui.estimate.proxyCredits !== proxyCredits
              ? ` (quoted ${ui.estimate.proxyCredits})`
              : ''}
            . Verify against ElevenLabs billing.
          </p>
        </div>
      </div>

      <div className="bb-meshy-controls__footer">
        <button
          type="button"
          className="bb-btn"
          disabled={!canEstimate}
          onClick={onEstimate}
          {...helpProps('ai.elevenlabs.estimate')}
        >
          Estimate
        </button>
        <button
          type="button"
          className="bb-btn bb-btn--primary"
          disabled={!canGenerate}
          onClick={onGenerate}
          {...helpProps('ai.elevenlabs.generate')}
        >
          {ui.phase === 'submitting' || ui.phase === 'running' ? 'Generating…' : 'Generate…'}
        </button>
      </div>
    </div>
  );
}
