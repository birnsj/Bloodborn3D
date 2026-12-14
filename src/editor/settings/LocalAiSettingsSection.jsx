/**
 * Settings → Local AI (Ollama / LM Studio detection, prefs, pull).
 */
import { useCallback, useState } from 'react';
import { LLM_PROVIDER_META } from '../../providers/llm/llmProviders.js';
import {
  fetchLlmStatus,
  pullLlmModel,
  saveLlmPrefs,
  testLlmConnection,
} from '../../io/llmClient.js';
import { saveAiAuthoringPrefs } from '../aiAuthoring/aiAuthoringPrefs.js';
import { helpProps } from '../../ui/hoverHelp/helpProps.js';

/**
 * @param {{
 *   status: object|null,
 *   setStatus: (s: object|null) => void,
 *   busy: boolean,
 *   setBusy: (b: boolean) => void,
 *   message: string,
 *   setMessage: (m: string) => void,
 * }} props
 */
export function LocalAiSettingsSection({
  status,
  setStatus,
  busy,
  setBusy,
  message,
  setMessage,
}) {
  const prefs = status?.prefs || { provider: 'openai', model: '', baseUrls: {} };
  const ollama = status?.providers?.ollama;
  const lmstudio = status?.providers?.lmstudio;
  const [ollamaUrlDraft, setOllamaUrlDraft] = useState('');
  const [lmUrlDraft, setLmUrlDraft] = useState('');
  const [pullModel, setPullModel] = useState('');

  const refresh = useCallback(async () => {
    setBusy(true);
    setMessage('');
    try {
      const next = await fetchLlmStatus();
      setStatus(next);
      setOllamaUrlDraft(next?.providers?.ollama?.baseUrl || '');
      setLmUrlDraft(next?.providers?.lmstudio?.baseUrl || '');
    } catch (err) {
      setMessage(String(err?.message || err));
    } finally {
      setBusy(false);
    }
  }, [setBusy, setMessage, setStatus]);

  const saveUrls = async () => {
    setBusy(true);
    setMessage('');
    try {
      const result = await saveLlmPrefs({
        provider: prefs.provider,
        model: prefs.model,
        baseUrls: {
          ollama: ollamaUrlDraft.trim() || undefined,
          lmstudio: lmUrlDraft.trim() || undefined,
        },
      });
      saveAiAuthoringPrefs({
        provider: result.prefs.provider,
        model: result.prefs.model,
      });
      setMessage('Local AI prefs saved.');
      await refresh();
    } catch (err) {
      setMessage(String(err?.message || err));
      setBusy(false);
    }
  };

  const testOne = async (provider) => {
    setBusy(true);
    setMessage('');
    try {
      const baseUrl = provider === 'ollama' ? ollamaUrlDraft : lmUrlDraft;
      const probe = await testLlmConnection({ provider, baseUrl });
      setMessage(
        probe.online
          ? `${LLM_PROVIDER_META[provider]?.label || provider}: online (${probe.models?.length || 0} models)`
          : `${LLM_PROVIDER_META[provider]?.label || provider}: offline — ${probe.message || 'not reachable'}`,
      );
      await refresh();
    } catch (err) {
      setMessage(String(err?.message || err));
      setBusy(false);
    }
  };

  const onProviderChange = async (provider) => {
    setBusy(true);
    try {
      const result = await saveLlmPrefs({ provider, model: prefs.model });
      saveAiAuthoringPrefs({ provider: result.prefs.provider, model: result.prefs.model });
      await refresh();
    } catch (err) {
      setMessage(String(err?.message || err));
      setBusy(false);
    }
  };

  const onModelChange = async (model) => {
    setBusy(true);
    try {
      const result = await saveLlmPrefs({ provider: prefs.provider, model });
      saveAiAuthoringPrefs({ provider: result.prefs.provider, model: result.prefs.model });
      setMessage(`Default model: ${model || '(none)'}`);
      setBusy(false);
    } catch (err) {
      setMessage(String(err?.message || err));
      setBusy(false);
    }
  };

  const doPull = async () => {
    const name = String(pullModel || '').trim();
    if (!name) {
      setMessage('Enter an Ollama model tag to pull.');
      return;
    }
    if (!window.confirm(`Pull Ollama model “${name}”? This downloads weights to your machine.`)) {
      return;
    }
    setBusy(true);
    setMessage(`Pulling ${name}…`);
    try {
      const result = await pullLlmModel({
        model: name,
        baseUrl: ollamaUrlDraft,
        confirmPull: true,
      });
      setMessage(`Pull finished: ${result.lastStatus || 'done'} (${name})`);
      await refresh();
    } catch (err) {
      setMessage(String(err?.message || err));
      setBusy(false);
    }
  };

  const modelOptions = (() => {
    if (prefs.provider === 'ollama') return ollama?.models || [];
    if (prefs.provider === 'lmstudio') return lmstudio?.models || [];
    return status?.providers?.openai?.models || [];
  })();

  return (
    <div className="bb-settings__local-ai">
      <p className="bb-settings__hint bb-settings__filter-keep" style={{ margin: '0 0 8px' }}>
        Run models on this machine with Ollama or LM Studio. Local chat is $0 but still requires
        an explicit Generate confirm. Installers open official sites only — nothing is bundled.
      </p>

      <label className="bb-settings__row" {...helpProps('settings.localAi.provider')}>
        <span className="bb-settings__label">Default provider</span>
        <span className="bb-settings__control">
          <select
            className="bb-input"
            value={prefs.provider || 'openai'}
            disabled={busy}
            onChange={(e) => { void onProviderChange(e.target.value); }}
          >
            <option value="openai">OpenAI (cloud)</option>
            <option value="ollama">Ollama (local)</option>
            <option value="lmstudio">LM Studio (local)</option>
          </select>
        </span>
      </label>

      <label className="bb-settings__row" {...helpProps('settings.localAi.model')}>
        <span className="bb-settings__label">Default model</span>
        <span className="bb-settings__control" style={{ flex: 1, minWidth: 0 }}>
          {modelOptions.length > 0 ? (
            <select
              className="bb-input"
              style={{ width: '100%' }}
              value={prefs.model || ''}
              disabled={busy}
              onChange={(e) => { void onModelChange(e.target.value); }}
            >
              <option value="">— select —</option>
              {modelOptions.map((m) => (
                <option key={m.id} value={m.id}>{m.label || m.id}</option>
              ))}
            </select>
          ) : (
            <input
              className="bb-input"
              style={{ width: '100%' }}
              value={prefs.model || ''}
              disabled={busy}
              placeholder={prefs.provider === 'openai' ? 'gpt-4o-mini' : 'model id'}
              onChange={(e) => {
                const v = e.target.value;
                setStatus((prev) => (prev ? {
                  ...prev,
                  prefs: { ...prev.prefs, model: v },
                } : prev));
              }}
              onBlur={(e) => { void onModelChange(e.target.value); }}
            />
          )}
        </span>
      </label>

      <div className="bb-settings__row bb-settings__filter-keep" style={{ alignItems: 'flex-start' }}>
        <span className="bb-settings__label">
          Ollama
          <span className="bb-settings__hint">
            {ollama?.online ? `Online · ${ollama.models?.length || 0} models` : 'Offline'}
            {!ollama?.online ? (
              <>
                {' · '}
                <a href={LLM_PROVIDER_META.ollama.downloadUrl} target="_blank" rel="noreferrer">
                  Download Ollama
                </a>
              </>
            ) : null}
          </span>
        </span>
        <span className="bb-settings__control" style={{ flex: 1, flexDirection: 'column', gap: 4, alignItems: 'stretch' }}>
          <input
            className="bb-input"
            value={ollamaUrlDraft || ollama?.baseUrl || ''}
            disabled={busy}
            placeholder={LLM_PROVIDER_META.ollama.defaultBaseUrl}
            onChange={(e) => setOllamaUrlDraft(e.target.value)}
            {...helpProps('settings.localAi.ollamaUrl')}
          />
          <span style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <button type="button" className="bb-btn bb-btn--ghost" disabled={busy} onClick={() => { void testOne('ollama'); }}>
              Test connection
            </button>
          </span>
        </span>
      </div>

      <div className="bb-settings__row bb-settings__filter-keep" style={{ alignItems: 'flex-start' }}>
        <span className="bb-settings__label">
          LM Studio
          <span className="bb-settings__hint">
            {lmstudio?.online ? `Online · ${lmstudio.models?.length || 0} models` : 'Offline'}
            {!lmstudio?.online ? (
              <>
                {' · '}
                <a href={LLM_PROVIDER_META.lmstudio.downloadUrl} target="_blank" rel="noreferrer">
                  Download LM Studio
                </a>
              </>
            ) : null}
            {' · enable Developer server'}
          </span>
        </span>
        <span className="bb-settings__control" style={{ flex: 1, flexDirection: 'column', gap: 4, alignItems: 'stretch' }}>
          <input
            className="bb-input"
            value={lmUrlDraft || lmstudio?.baseUrl || ''}
            disabled={busy}
            placeholder={LLM_PROVIDER_META.lmstudio.defaultBaseUrl}
            onChange={(e) => setLmUrlDraft(e.target.value)}
            {...helpProps('settings.localAi.lmstudioUrl')}
          />
          <button type="button" className="bb-btn bb-btn--ghost" disabled={busy} onClick={() => { void testOne('lmstudio'); }}>
            Test connection
          </button>
        </span>
      </div>

      <div className="bb-settings__row bb-settings__filter-keep" style={{ gap: 6, justifyContent: 'flex-start' }}>
        <button type="button" className="bb-btn bb-btn--active" disabled={busy} onClick={() => { void saveUrls(); }}>
          Save URLs
        </button>
        <button type="button" className="bb-btn bb-btn--ghost" disabled={busy} onClick={() => { void refresh(); }}>
          Refresh status
        </button>
        {status?.tier ? (
          <span className="bb-settings__hint">Suggested tier: {status.tier}</span>
        ) : null}
      </div>

      {Array.isArray(ollama?.recommended) && ollama.recommended.length > 0 ? (
        <div className="bb-settings__filter-keep" style={{ marginTop: 8 }}>
          <p className="bb-settings__hint" style={{ margin: '0 0 4px' }}>
            Recommended Ollama models for this machine:
          </p>
          <ul className="bb-settings__hint" style={{ margin: 0, paddingLeft: 18 }}>
            {ollama.recommended.map((m) => (
              <li key={m.id}>
                <button
                  type="button"
                  className="bb-btn bb-btn--ghost"
                  style={{ padding: '0 4px', fontSize: 'inherit' }}
                  disabled={busy}
                  onClick={() => setPullModel(m.id)}
                >
                  {m.label}
                </button>
                {' '}
                <code>{m.id}</code>
              </li>
            ))}
          </ul>
          <label className="bb-settings__row" style={{ marginTop: 6 }} {...helpProps('settings.localAi.pull')}>
            <span className="bb-settings__label">Pull model</span>
            <span className="bb-settings__control" style={{ flex: 1, gap: 6 }}>
              <input
                className="bb-input"
                style={{ flex: 1 }}
                value={pullModel}
                disabled={busy}
                placeholder="llama3.2:3b"
                onChange={(e) => setPullModel(e.target.value)}
              />
              <button type="button" className="bb-btn bb-btn--active" disabled={busy} onClick={() => { void doPull(); }}>
                Pull
              </button>
            </span>
          </label>
        </div>
      ) : null}

      {message ? (
        <p className="bb-settings__hint" style={{ margin: '6px 0 0' }}>{message}</p>
      ) : null}
    </div>
  );
}
