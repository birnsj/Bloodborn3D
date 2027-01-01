/**
 * Shared AI Authoring Collapsible: provider, model, prompt, generate/refine, preview/apply.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { Collapsible } from '../../ui/Collapsible.jsx';
import { helpProps } from '../../ui/hoverHelp/helpProps.js';
import {
  chatLlm,
  connectOllama,
  estimateLlmChat,
  fetchLlmStatus,
  listLlmModels,
  saveLlmPrefs,
} from '../../io/llmClient.js';
import { LLM_PROVIDER_META, isLocalLlmProvider } from '../../providers/llm/llmProviders.js';
import { suggestedModelsFor } from '../../providers/llm/recommendedModels.js';
import {
  loadAiAuthoringPrefs,
  loadDomainPrompt,
  saveAiAuthoringPrefs,
  saveDomainPrompt,
} from './aiAuthoringPrefs.js';
import { localModelChoices } from './localModelChoices.js';
import { AssetSelect } from '../assets/AssetSelect.jsx';

function offlineStatusFor(provider, probeMessage) {
  const meta = LLM_PROVIDER_META[provider];
  const name = meta?.label || provider;
  const detail = probeMessage ? ` (${probeMessage})` : '';
  if (provider === 'ollama') {
    return `${name} is not running${detail}. Install/start Ollama, then Refresh models. Pick a model from the list after it is up.`;
  }
  return `${name} offline${detail}.`;
}

/** Cloud OpenAI-style ids that must not stick when switching to Ollama. */
function looksLikeCloudModelId(id) {
  return /^(gpt-|o1|o3|chatgpt|text-davinci|davinci|curie|babbage|ada)/i.test(String(id || '').trim());
}

/**
 * @param {string} provider
 * @param {string} model
 * @param {{ id: string }[]} modelList
 * @param {{ allowTyped?: boolean }} [opts]
 */
function resolveModelForProvider(provider, model, modelList = [], opts = {}) {
  const ids = modelList.map((m) => m.id).filter(Boolean);
  const current = String(model || '').trim();
  const allowTyped = opts.allowTyped !== false;

  if (!isLocalLlmProvider(provider)) {
    return current || 'gpt-4o-mini';
  }
  if (current && ids.includes(current)) return current;
  // Keep a user-typed local tag even when the probe list is empty / still loading.
  if (allowTyped && current && !looksLikeCloudModelId(current)) return current;
  // Drop stale cloud model ids (e.g. gpt-4o-mini) when switching to a local provider.
  return ids[0] || '';
}

function persistPrefs(provider, model) {
  const next = saveAiAuthoringPrefs({ provider, model });
  void saveLlmPrefs({ provider, model }).catch(() => {});
  return next;
}

/**
 * @param {{
 *   domainId: string,
 *   storageKey?: string,
 *   defaultOpen?: boolean,
 *   buildMessages: (ctx: { prompt: string, refine: boolean, contextSnapshot: unknown, chosenAsset: object|null }) =>
 *     { role: string, content: string }[],
 *   parseAndValidate: (raw: string, ctx?: { refine?: boolean, prompt?: string, chosenAsset?: object|null }) =>
 *     { ok: true, value: unknown } | { ok: false, error: string },
 *   onApply: (normalized: unknown) => void,
 *   contextSnapshot?: unknown,
 *   disabled?: boolean,
 *   systemPrompt?: string,
 *   assetPicker?: { label: string, assets: object[], value: string, onChange: (id: string) => void, emptyLabel?: string } | null,
 * }} props
 */
export function AiAuthoringPanel({
  domainId,
  storageKey,
  defaultOpen = false,
  buildMessages,
  parseAndValidate,
  onApply,
  contextSnapshot = null,
  disabled = false,
  systemPrompt,
  assetPicker = null,
}) {
  const [prefs, setPrefs] = useState(() => loadAiAuthoringPrefs());
  const [prompt, setPrompt] = useState(() => loadDomainPrompt(domainId));
  const [models, setModels] = useState([]);
  const [recommended, setRecommended] = useState(() => suggestedModelsFor());
  const [localOnline, setLocalOnline] = useState(null);
  const [connecting, setConnecting] = useState(false);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const [busyElapsedSec, setBusyElapsedSec] = useState(0);
  const [busyMeta, setBusyMeta] = useState({
    provider: '',
    model: '',
    cost: '',
    refine: false,
  });
  const [estimateLabel, setEstimateLabel] = useState('');
  const [rawPreview, setRawPreview] = useState('');
  const abortRef = useRef(null);
  const runIdRef = useRef(0);
  const prefsRef = useRef(prefs);
  const onApplyRef = useRef(onApply);
  const parseAndValidateRef = useRef(parseAndValidate);
  const buildMessagesRef = useRef(buildMessages);
  const contextSnapshotRef = useRef(contextSnapshot);
  const assetPickerRef = useRef(assetPicker);
  useEffect(() => {
    prefsRef.current = prefs;
  }, [prefs]);
  useEffect(() => {
    onApplyRef.current = onApply;
    parseAndValidateRef.current = parseAndValidate;
    buildMessagesRef.current = buildMessages;
    contextSnapshotRef.current = contextSnapshot;
    assetPickerRef.current = assetPicker;
  }, [onApply, parseAndValidate, buildMessages, contextSnapshot, assetPicker]);

  // Elapsed seconds only — never write status from the timer. A late setStatus from
  // the interval used to overwrite "Applied" / errors and leave Generate looking stuck.
  useEffect(() => {
    if (!busy) return undefined;
    const started = Date.now();
    const id = window.setInterval(() => {
      setBusyElapsedSec(Math.floor((Date.now() - started) / 1000));
    }, 1000);
    return () => window.clearInterval(id);
  }, [busy]);

  const busyStatus = busy
    ? (() => {
      const verb = busyMeta.refine ? 'Refining' : 'Generating';
      const tail = [
        busyMeta.provider && busyMeta.model ? `${busyMeta.provider}/${busyMeta.model}` : '',
        busyMeta.cost,
      ].filter(Boolean).join(' · ');
      return `${verb}… ${busyElapsedSec}s${tail ? ` · ${tail}` : ''}`;
    })()
    : '';
  const shownStatus = busy ? busyStatus : status;

  const refreshModels = useCallback(async (provider = prefsRef.current.provider) => {
    if (!isLocalLlmProvider(provider)) {
      setModels([]);
      setLocalOnline(null);
      return { list: [], online: null, message: null };
    }
    try {
      const probe = await listLlmModels({ provider });
      const list = probe.models || [];
      const online = probe.online === true;
      setModels(list);
      setLocalOnline(online);
      return { list, online, message: probe.message || null };
    } catch (err) {
      setModels([]);
      setLocalOnline(false);
      return { list: [], online: false, message: String(err?.message || err) };
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const st = await fetchLlmStatus();
        if (cancelled) return;
        const provider = st?.prefs?.provider || prefsRef.current.provider;
        const list = isLocalLlmProvider(provider)
          ? (st?.providers?.[provider]?.models || [])
          : (st?.providers?.openai?.models || []);
        setModels(list);
        if (isLocalLlmProvider(provider)) {
          setLocalOnline(st?.providers?.[provider]?.online === true);
          setRecommended(suggestedModelsFor());
        }
        const model = resolveModelForProvider(
          provider,
          st?.prefs?.model ?? prefsRef.current.model,
          list,
        );
        setPrefs(persistPrefs(provider, model));
        if (isLocalLlmProvider(provider)) setEstimateLabel('$0 / Local');
        if (isLocalLlmProvider(provider) && list.length === 0) {
          const probed = await refreshModels(provider);
          if (cancelled) return;
          if (probed.list.length) {
            const nextModel = resolveModelForProvider(provider, model, probed.list);
            setPrefs(persistPrefs(provider, nextModel));
            setStatus('');
          } else {
            setStatus(offlineStatusFor(provider, probed.message));
          }
        }
      } catch {
        /* offline */
      }
      if (!cancelled) {
        setRecommended(suggestedModelsFor());
      }
    })();
    return () => { cancelled = true; };
  }, [domainId, refreshModels]);

  const onProviderChange = (provider) => {
    setEstimateLabel(isLocalLlmProvider(provider) ? '$0 / Local' : '');
    setRecommended(suggestedModelsFor());
    void (async () => {
      if (!isLocalLlmProvider(provider)) {
        setLocalOnline(null);
        setPrefs(persistPrefs(provider, resolveModelForProvider(provider, prefsRef.current.model, [])));
        setStatus('');
        return;
      }
      const probed = await refreshModels(provider);
      const model = resolveModelForProvider(provider, prefsRef.current.model, probed.list);
      setPrefs(persistPrefs(provider, model));
      if (probed.list.length && model) setStatus('');
      else if (probed.list.length) setStatus('Pick a model from the list.');
      else setStatus(offlineStatusFor(provider, probed.message));
    })();
  };

  const onModelSelect = (model) => {
    setPrefs(persistPrefs(prefs.provider, model));
    if (
      isLocalLlmProvider(prefs.provider)
      && model
      && !models.some((row) => row.id === model)
    ) {
      setStatus(`Model set to ${model}. Pull it if it is not installed yet.`);
    }
  };

  /** Free-text model field: keep keystrokes; do not re-probe (that was wiping the value). */
  const onModelTyped = (model) => {
    const next = saveAiAuthoringPrefs({ provider: prefs.provider, model });
    setPrefs(next);
  };

  const onModelTypedCommit = () => {
    const model = String(prefs.model || '').trim();
    setPrefs(persistPrefs(prefs.provider, model));
  };

  const onPromptChange = (value) => {
    setPrompt(value);
    saveDomainPrompt(domainId, value);
  };

  const onConnect = () => {
    const provider = 'ollama';
    const label = 'Ollama';
    void (async () => {
      setConnecting(true);
      setStatus(`Connecting to ${label}…`);
      try {
        const result = await connectOllama();
        const probed = await refreshModels(provider);
        const online = result.online === true || probed.online === true;
        const list = probed.list.length ? probed.list : (result.models || []);
        if (list.length) setModels(list);
        setLocalOnline(online);
        const model = resolveModelForProvider(provider, prefsRef.current.model, list);
        setPrefs(persistPrefs(provider, model));
        if (!online) {
          setStatus(result.installed === false
            ? `${label} is not installed. Download ${label}, then Connect.`
            : (result.message || offlineStatusFor(provider, probed.message)));
          return;
        }
        setStatus(list.length
          ? `Connected. Found ${list.length} model${list.length === 1 ? '' : 's'}.`
          : 'Connected. No models downloaded yet.');
      } catch (err) {
        setLocalOnline(false);
        setStatus(String(err?.message || err || 'Connect failed'));
      } finally {
        setConnecting(false);
      }
    })();
  };

  const runGenerate = useCallback(async (refine) => {
    const text = String(prompt || '').trim();
    if (!text) {
      setStatus('Enter a prompt first.');
      return;
    }

    let provider = prefs.provider;
    let model = String(prefs.model || '').trim();

    if (isLocalLlmProvider(provider) && !model) {
      const probed = await refreshModels(provider);
      model = resolveModelForProvider(provider, model, probed.list);
      if (model) {
        setPrefs(persistPrefs(provider, model));
      } else {
        setStatus(probed.list.length
          ? 'Pick a model from the list, then Generate.'
          : offlineStatusFor(provider, probed.message));
        return;
      }
    }

    const runId = ++runIdRef.current;
    setBusyMeta({ provider, model, cost: '', refine: Boolean(refine) });
    setBusy(true);
    setBusyElapsedSec(0);
    setRawPreview('');
    abortRef.current = new AbortController();
    try {
      const picker = assetPickerRef.current;
      const chosenAsset = picker?.value
        ? (picker.assets || []).find((asset) => asset.id === picker.value) || { id: picker.value }
        : null;
      const messages = buildMessagesRef.current({
        prompt: text,
        refine,
        contextSnapshot: contextSnapshotRef.current,
        chosenAsset,
      });
      // Generate / Refine click is the confirm gate (no native dialog).
      const estimate = await estimateLlmChat({
        provider,
        model,
        messages,
        systemPrompt,
      });
      if (runId !== runIdRef.current) return;
      const cost = estimate.local
        ? '$0 / Local'
        : (estimate.estimatedUsdLabel || '');
      setEstimateLabel(cost);
      setBusyMeta({
        provider,
        model,
        cost,
        refine: Boolean(refine),
      });
      const chat = await chatLlm({
        estimateId: estimate.estimateId,
        confirmSpend: true,
      });
      if (runId !== runIdRef.current) return;
      const raw = chat.reply || '';
      const parsed = parseAndValidateRef.current(raw, { refine, prompt: text, chosenAsset });
      if (!parsed?.ok) {
        setRawPreview(raw);
        setStatus(parsed?.error || 'Could not parse model output. See reply below.');
        return;
      }
      // Apply immediately — Generate should change the asset (undoable via HistoryStack).
      // Use refs so a long local-LLM wait still applies into the latest draft setter.
      const applied = onApplyRef.current(parsed.value);
      setRawPreview('');
      setStatus(
        typeof applied === 'string' && applied.trim()
          ? applied
          : (refine ? 'Refined and applied (Ctrl+Z to undo).' : 'Applied (Ctrl+Z to undo).'),
      );
    } catch (err) {
      if (runId !== runIdRef.current) return;
      if (err?.code === 'ABORTED' || abortRef.current?.signal?.aborted) {
        setStatus('Cancelled.');
      } else {
        setStatus(String(err?.message || err || 'Generate failed'));
      }
    } finally {
      if (runId === runIdRef.current) {
        setBusy(false);
        abortRef.current = null;
      }
    }
  }, [prefs.model, prefs.provider, prompt, refreshModels, systemPrompt]);

  const onCancel = () => {
    runIdRef.current += 1;
    abortRef.current?.abort();
    abortRef.current = null;
    setBusy(false);
    setStatus('Cancelled.');
  };

  const local = isLocalLlmProvider(prefs.provider);
  const modelChoices = local
    ? localModelChoices(models, recommended, prefs.model)
    : models;

  return (
    <Collapsible
      title="AI Authoring"
      storageKey={storageKey || `aiAuthoring.${domainId}`}
      defaultOpen={defaultOpen}
    >
      <div className="bb-ai-authoring">
        <label className="bb-field" {...helpProps('aiAuthoring.provider')}>
          <span>Provider</span>
          <select
            className="bb-input"
            value={prefs.provider}
            disabled={disabled || busy || connecting}
            onChange={(e) => onProviderChange(e.target.value)}
          >
            {Object.values(LLM_PROVIDER_META).map((meta) => (
              <option key={meta.id} value={meta.id}>{meta.label}</option>
            ))}
          </select>
        </label>
        <label className="bb-field" {...helpProps('aiAuthoring.model')}>
          <span>Model</span>
          {modelChoices.length > 0 ? (
            <select
              className="bb-input"
              value={prefs.model || ''}
              disabled={disabled || busy || connecting}
              onChange={(e) => onModelSelect(e.target.value)}
            >
              <option value="">— select —</option>
              {modelChoices.map((m) => (
                <option key={m.id} value={m.id}>{m.label || m.id}</option>
              ))}
            </select>
          ) : (
            <input
              className="bb-input"
              value={prefs.model || ''}
              disabled={disabled || busy}
              placeholder={local ? 'e.g. llama3.2:3b' : 'model id'}
              onChange={(e) => onModelTyped(e.target.value)}
              onBlur={onModelTypedCommit}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  onModelTypedCommit();
                }
              }}
            />
          )}
        </label>
        {assetPicker ? (
          <>
            <label className="bb-field" {...helpProps('aiAuthoring.asset')}>
              <span>{assetPicker.label}</span>
              <AssetSelect
                value={assetPicker.value || ''}
                assets={assetPicker.assets || []}
                disabled={disabled || busy || connecting}
                emptyLabel={assetPicker.emptyLabel || 'None'}
                ariaLabel={assetPicker.label}
                onChange={(id) => assetPicker.onChange?.(id || '')}
              />
            </label>
            <p className="bb-settings__hint bb-ai-authoring__asset-hint">
              Choose a {String(assetPicker.label || 'asset').trim().toLowerCase()}, then say use this or change texture.
            </p>
          </>
        ) : null}
        {local ? (
          <div className="bb-ai-authoring__local" style={{ marginBottom: 8 }}>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
              <button
                type="button"
                className="bb-btn bb-btn--ghost"
                disabled={disabled || busy || connecting}
                onClick={() => {
                  void (async () => {
                    setStatus('Refreshing models…');
                    const probed = await refreshModels(prefs.provider);
                    const model = resolveModelForProvider(prefs.provider, prefs.model, probed.list);
                    setPrefs(persistPrefs(prefs.provider, model));
                    setStatus(probed.list.length
                      ? `Found ${probed.list.length} model${probed.list.length === 1 ? '' : 's'}.`
                      : offlineStatusFor(prefs.provider, probed.message));
                  })();
                }}
                {...helpProps('aiAuthoring.refreshModels')}
              >
                Refresh models
              </button>
              {localOnline === false && prefs.provider === 'ollama' ? (
                <button
                  type="button"
                  className="bb-btn bb-btn--active"
                  disabled={disabled || busy || connecting}
                  onClick={onConnect}
                  {...helpProps('aiAuthoring.connectLocal')}
                >
                  {connecting ? 'Connecting…' : 'Connect'}
                </button>
              ) : null}
              <span className="bb-settings__hint">
                {localOnline === true ? 'Online' : localOnline === false ? 'Offline' : '…'}
                {localOnline === false && LLM_PROVIDER_META[prefs.provider]?.downloadUrl ? (
                  <>
                    {' · '}
                    <a
                      href={LLM_PROVIDER_META[prefs.provider].downloadUrl}
                      target="_blank"
                      rel="noreferrer"
                    >
                      Download Ollama
                    </a>
                  </>
                ) : null}
                {' · Edit → Settings → Local AI'}
              </span>
            </div>
            {localOnline === false ? (
              <p className="bb-settings__hint" style={{ margin: '6px 0 0' }}>
                Pick a model from the list. After Ollama is running, pull it in a terminal
                {' '}(<code>ollama pull llama3.2:3b</code>) or Settings → Local AI.
              </p>
            ) : null}
          </div>
        ) : null}
        <label className="bb-field" {...helpProps('aiAuthoring.prompt')}>
          <span>Prompt</span>
          <textarea
            className="bb-input bb-ai-prompt bb-ai-authoring__prompt"
            rows={8}
            value={prompt}
            disabled={disabled || busy}
            placeholder={assetPicker
              ? 'use this, change texture, or describe what to create or change…'
              : 'Describe what to create or change…'}
            onChange={(e) => onPromptChange(e.target.value)}
          />
        </label>
        {shownStatus ? (
          <p className="bb-settings__hint" style={{ margin: '0 0 6px' }}>{shownStatus}</p>
        ) : null}
        <div className="bb-ai-authoring__actions" style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          <button
            type="button"
            className="bb-btn bb-btn--active"
            disabled={disabled || busy || connecting}
            onClick={() => { void runGenerate(false); }}
            {...helpProps('aiAuthoring.generate')}
          >
            {busy ? `Generating… ${busyElapsedSec}s` : 'Generate'}
          </button>
          <button
            type="button"
            className="bb-btn bb-btn--ghost"
            disabled={disabled || busy || connecting}
            onClick={() => { void runGenerate(true); }}
            {...helpProps('aiAuthoring.refine')}
          >
            Refine
          </button>
          {busy ? (
            <button type="button" className="bb-btn bb-btn--ghost" onClick={onCancel}>
              Cancel
            </button>
          ) : null}
          {estimateLabel ? (
            <span className="bb-settings__hint">{estimateLabel}</span>
          ) : null}
        </div>
        {rawPreview && !busy ? (
          <div className="bb-ai-authoring__preview" style={{ marginTop: 8 }}>
            <p className="bb-settings__hint" style={{ margin: '0 0 4px' }}>
              Model reply (not applied — fix the prompt or try again):
            </p>
            <pre
              className="bb-input"
              style={{
                maxHeight: 160,
                overflow: 'auto',
                whiteSpace: 'pre-wrap',
                fontSize: 11,
                margin: 0,
              }}
            >
              {rawPreview.slice(0, 4000)}
            </pre>
          </div>
        ) : null}
      </div>
    </Collapsible>
  );
}
