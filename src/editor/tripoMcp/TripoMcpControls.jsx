import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAssetBrowser } from '../assets/AssetBrowserContext.jsx';
import { useEditorDialogs } from '../../ui/dialogs/EditorDialogContext.jsx';
import {
  suppressNativeImageMenu,
  useEditorContextMenu,
} from '../../ui/contextMenu/EditorContextMenu.jsx';
import { helpProps } from '../../ui/hoverHelp/helpProps.js';
import {
  CHARACTER_HEIGHT_PRESETS,
  characterHeightOverridesFromSettings,
  getCharacterStatureMeters,
} from '../../core/characterHeightPresets.js';
import { useEditorSettings } from '../EditorSettingsContext.jsx';
import { useSendToWhiteboard } from '../canvas/useSendToWhiteboard.js';
import {
  getAiAssetsUiState,
  removeGenerationReference,
  subscribeAiAssetsUi,
} from '../aiAssets/aiAssetsUiStore.js';
import { projectArtPreviewUrl } from '../projectArt/projectArtStore.js';
import { openProjectArtFloat } from '../projectArt/projectArtFloatStore.js';
import { sendProjectArtToTripoStudio } from '../projectArt/generationHandoff.js';
import { useProjectArtItemsDrop } from '../projectArt/useProjectArtItemsDrop.js';
import {
  TRIPO_MCP_ASSET_CATEGORIES,
  TRIPO_MCP_CHARACTER_GENERATION_PRESETS,
  TRIPO_MCP_MODE_GROUPS,
  TRIPO_MCP_MODES,
  TRIPO_MCP_PROP_GENERATION_PRESETS,
  getTripoMcpCharacterPreset,
  getTripoMcpMode,
  getTripoMcpPropPreset,
  isTripoMcpGenerationMode,
  matchTripoMcpCharacterPresetId,
  matchTripoMcpPropPresetId,
} from '../../providers/tripoMcp/tripoMcpModels.js';
import { TRIPO_POSE_MODES } from '../../providers/tripo/tripoFormSchema.js';
import {
  TRIPO_MCP_OAUTH_CHANNEL,
  TRIPO_MCP_OAUTH_STORAGE_KEY,
} from '../../providers/tripoMcp/tripoMcpOAuthEvents.js';
import { TripoMcpFormFields } from './TripoMcpFormFields.jsx';
import {
  getTripoMcpUiState,
  subscribeTripoMcpUi,
  tripoMcpApplyPreset,
  tripoMcpClearReference,
  tripoMcpConnect,
  tripoMcpEstimate,
  tripoMcpGenerate,
  tripoMcpHasMeshInput,
  tripoMcpLogin,
  tripoMcpLogout,
  tripoMcpSetFormValue,
  tripoMcpSetMode,
  tripoMcpUploadReferenceFile,
} from './tripoMcpUiStore.js';

const MULTIVIEW_SLOTS = [
  { id: 'front', label: 'Front' },
  { id: 'left', label: 'Left' },
  { id: 'right', label: 'Right' },
  { id: 'back', label: 'Back' },
];

/**
 * Tripo Studio MCP generation controls — Mode parity with CLI Tripo (Studio tools).
 */
export function TripoMcpControls() {
  const [ui, setUi] = useState(() => getTripoMcpUiState());
  const [aiUi, setAiUi] = useState(() => getAiAssetsUiState());
  const { notify, setStatus } = useAssetBrowser();
  const { confirm } = useEditorDialogs();
  const { openFromEvent } = useEditorContextMenu();
  const { urlMenuItem, artMenuItem } = useSendToWhiteboard();
  const { settings } = useEditorSettings();
  const heightOverrides = characterHeightOverridesFromSettings(settings);
  const fileRef = useRef(null);
  const viewFileRefs = useRef({});
  const connectedRef = useRef(false);
  const notifyRef = useRef(notify);

  useEffect(() => {
    notifyRef.current = notify;
  }, [notify]);
  useEffect(() => subscribeTripoMcpUi(setUi), []);
  useEffect(() => subscribeAiAssetsUi(setAiUi), []);
  useEffect(() => {
    if (connectedRef.current) return undefined;
    connectedRef.current = true;
    tripoMcpConnect().catch(() => {});
    return undefined;
  }, []);

  useEffect(() => {
    let cancelled = false;
    const refreshAfterAuth = async () => {
      try {
        const status = await tripoMcpConnect();
        if (cancelled) return;
        if (status?.connected) {
          notifyRef.current?.('Tripo Studio MCP connected');
        }
      } catch {
        // Stay on waiting UI.
      }
    };
    const onStorage = (event) => {
      if (event.key !== TRIPO_MCP_OAUTH_STORAGE_KEY || !event.newValue) return;
      try {
        const payload = JSON.parse(event.newValue);
        if (payload?.status === 'connected' || payload?.status === 'tokens-saved') {
          refreshAfterAuth();
        }
      } catch {
        // ignore
      }
    };
    let channel = null;
    try {
      channel = new BroadcastChannel(TRIPO_MCP_OAUTH_CHANNEL);
      channel.onmessage = (event) => {
        const payload = event?.data;
        if (payload?.status === 'connected' || payload?.status === 'tokens-saved') {
          refreshAfterAuth();
        }
      };
    } catch {
      channel = null;
    }
    window.addEventListener('storage', onStorage);
    let pollTimer = null;
    if (ui.authorizationUrl && !ui.connected) {
      pollTimer = window.setInterval(() => {
        if (!cancelled) refreshAfterAuth();
      }, 2000);
    }
    return () => {
      cancelled = true;
      window.removeEventListener('storage', onStorage);
      if (pollTimer) window.clearInterval(pollTimer);
      try { channel?.close(); } catch { /* ignore */ }
    };
  }, [ui.authorizationUrl, ui.connected]);

  const form = useMemo(() => ui.formValues || {}, [ui.formValues]);
  const mode = useMemo(() => getTripoMcpMode(form.mode), [form.mode]);
  const isCharacter = form.asset_category === 'character';
  const showPresets = isTripoMcpGenerationMode(form.mode);
  const needsImage = Boolean(mode.needsImage);
  const needsMultiview = Boolean(mode.needsMultiview);
  const showReference = needsImage || needsMultiview || showPresets;
  const generationPresetId = useMemo(
    () => (isCharacter
      ? matchTripoMcpCharacterPresetId(form)
      : matchTripoMcpPropPresetId(form)),
    [form, isCharacter],
  );
  const generationPresets = isCharacter
    ? TRIPO_MCP_CHARACTER_GENERATION_PRESETS
    : TRIPO_MCP_PROP_GENERATION_PRESETS;
  const trayRefs = aiUi.generationReferences || [];
  const localCredits = ui.estimate?.credits
    ?? ui.localCreditEstimate?.credits
    ?? null;
  const meshReady = tripoMcpHasMeshInput() || Boolean(ui.job?.modelId);

  const onPickFromTray = useCallback(async (ref) => {
    try {
      setStatus('Preparing Tripo Studio reference…');
      const res = await sendProjectArtToTripoStudio({ item: ref });
      if (res?.message) setStatus(res.message);
      else setStatus(`Tripo Studio reference: ${ref.title || ref.id}`);
    } catch (err) {
      notify(err.message || String(err));
    }
  }, [notify, setStatus]);

  const onProjectArtItemsDropped = useCallback(async (items) => {
    setStatus('Preparing Tripo Studio reference…');
    const res = await sendProjectArtToTripoStudio({ item: items[0], items });
    if (res?.message) setStatus(res.message);
  }, [setStatus]);

  const { isOver: refDropOver, dropProps: refDropProps } = useProjectArtItemsDrop({
    onItems: onProjectArtItemsDropped,
    enabled: !ui.busy && showReference && !needsMultiview,
    notify,
  });

  const openReferencePreview = useCallback((armRegion = false) => {
    const ref = ui.reference;
    if (!ref?.previewUrl) return;
    openProjectArtFloat({
      id: 'tripo-studio-reference',
      title: ref.title || 'Reference',
      imageUrl: ref.previewUrl,
      context: 'tripo-studio',
    }, { armRegion });
  }, [ui.reference]);

  const onLogin = async () => {
    try {
      const result = await tripoMcpLogin();
      if (result.authorizationUrl) {
        window.open(result.authorizationUrl, '_blank', 'noopener,noreferrer');
        notify('Complete Tripo Studio sign-in in the browser — this panel will connect when done.');
      } else if (result.connected) {
        notify('Tripo Studio MCP connected');
      }
    } catch (err) {
      notify(err.message);
    }
  };

  const onEstimate = async () => {
    try {
      const est = await tripoMcpEstimate();
      const label = est.credits == null ? 'not listed' : `${est.credits} Studio credits (reference)`;
      notify(`Estimate ≈ ${label}`);
    } catch (err) {
      notify(err.message);
    }
  };

  const onGenerate = async () => {
    try {
      let estimate = ui.estimate;
      if (!estimate?.estimateId) {
        estimate = await tripoMcpEstimate();
      }
      const cost = estimate.credits == null
        ? 'an unpublished Studio list price'
        : `about ${estimate.credits} Studio credits`;
      const ok = await confirm(
        `Spend ${cost}?\n\n${estimate.summary || ''}\n\n${estimate.note || ''}`,
        {
          title: 'Approve Tripo Studio spend',
          confirmLabel: 'Generate',
        },
      );
      if (!ok) return;
      setStatus('Tripo Studio generating…');
      await tripoMcpGenerate({ confirmSpend: true });
      setStatus('Tripo Studio generation finished');
      notify('Tripo Studio generation finished');
    } catch (err) {
      setStatus(err.message || 'Tripo Studio generate failed');
      notify(err.message);
    }
  };

  const renderMultiviewSlot = (slot) => {
    const ref = ui.viewReferences?.[slot];
    const label = MULTIVIEW_SLOTS.find((s) => s.id === slot)?.label || slot;
    return (
      <div key={slot} className="bb-meshy-controls__ref">
        <span className="bb-field-caption">{label}{slot === 'front' ? ' (required)' : ''}</span>
        {ref?.previewUrl ? (
          <div className="bb-meshy-controls__ref-preview">
            <img
              src={ref.previewUrl}
              alt=""
              draggable={false}
              onContextMenu={(event) => {
                openFromEvent(event, [
                  urlMenuItem(ref.previewUrl, ref.title || `${label} reference`),
                  {
                    id: 'clear',
                    label: 'Remove Reference',
                    onSelect: () => tripoMcpClearReference(slot),
                  },
                ]);
              }}
            />
            <button
              type="button"
              className="bb-btn bb-btn--ghost"
              disabled={ui.busy}
              onClick={() => tripoMcpClearReference(slot)}
            >
              Remove
            </button>
          </div>
        ) : (
          <div className="bb-muted">Import an image…</div>
        )}
        <button
          type="button"
          className="bb-btn"
          disabled={ui.busy}
          onClick={() => viewFileRefs.current[slot]?.click()}
        >
          Import Image…
        </button>
        <input
          ref={(el) => { viewFileRefs.current[slot] = el; }}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          hidden
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            if (file) {
              tripoMcpUploadReferenceFile(file, slot).catch((err) => notify(err.message));
            }
          }}
        />
      </div>
    );
  };

  return (
    <div className="bb-meshy-controls">
      <div className="bb-meshy-controls__scroll">
        <div className="bb-openart__status-row">
          <span className={`bb-openart__pill${ui.connected ? ' is-ok' : ' is-bad'}`}>
            <span className="bb-openart__pill-dot" aria-hidden />
            {ui.connected ? 'Connected' : 'Not connected'}
          </span>
          <span className="bb-muted">Studio subscription · not API credits</span>
          {!ui.connected && (
            <button type="button" className="bb-btn" disabled={ui.busy} onClick={onLogin} {...helpProps('tripoMcp.login')}>
              Log in…
            </button>
          )}
          <button
            type="button"
            className="bb-btn bb-btn--ghost"
            disabled={ui.busy}
            onClick={() => tripoMcpConnect().catch((e) => notify(e.message))}
          >
            Refresh
          </button>
          {ui.connected && (
            <button
              type="button"
              className="bb-btn bb-btn--ghost"
              disabled={ui.busy}
              onClick={() => tripoMcpLogout().catch((e) => notify(e.message))}
            >
              Log out
            </button>
          )}
        </div>

        {ui.authorizationUrl && !ui.connected && (
          <p className="bb-muted">
            Waiting for OAuth — finish sign-in in the browser window (this panel will connect when done).
            {' '}
            <a href={ui.authorizationUrl} target="_blank" rel="noreferrer">Open auth URL</a>
          </p>
        )}

        {ui.error && (
          <div className="bb-openart__error" role="alert">
            {ui.errorCode ? `[${ui.errorCode}] ` : ''}{ui.error}
          </div>
        )}

        {showReference && !needsMultiview && (
          <div className="bb-meshy-controls__ref" {...helpProps('tripoMcp.reference')}>
            <span className="bb-field-caption">
              {needsImage ? 'Reference image' : 'Reference image (optional for this mode)'}
            </span>
            <div
              className={`bb-meshy-controls__ref-stage${refDropOver ? ' is-drop-target' : ''}`}
              title="Drop Project Art or Drive images here, or import a file"
              {...refDropProps}
            >
              {ui.reference?.previewUrl ? (
                <img
                  src={ui.reference.previewUrl}
                  alt={ui.reference.title || 'Reference'}
                  title="Double-click to open the large preview"
                  draggable={false}
                  onDoubleClick={() => openReferencePreview(false)}
                  onContextMenu={(event) => {
                    openFromEvent(event, [
                      urlMenuItem(ui.reference?.previewUrl, ui.reference?.title || 'Tripo Studio reference'),
                      {
                        id: 'clear',
                        label: 'Remove Reference',
                        onSelect: () => tripoMcpClearReference(),
                      },
                    ]);
                  }}
                />
              ) : (
                <div className="bb-muted">
                  {needsImage
                    ? 'Drop a Project Art image here, pick a tray reference, or import a file.'
                    : 'Optional. Text modes do not need an image.'}
                </div>
              )}
            </div>
            <div className="bb-meshy-controls__ref-actions">
              <button
                type="button"
                className="bb-btn"
                disabled={ui.busy}
                onClick={() => fileRef.current?.click()}
              >
                Import Image…
              </button>
            </div>
            <input
              ref={fileRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              hidden
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (file) {
                  tripoMcpUploadReferenceFile(file).catch((err) => notify(err.message));
                }
              }}
            />
          </div>
        )}

        {needsMultiview && MULTIVIEW_SLOTS.map((slot) => renderMultiviewSlot(slot.id))}

        {trayRefs.length > 0 && showReference && (
          <div className="bb-meshy-controls__tray">
            <span className="bb-field-caption">Project Art references</span>
            <div className="bb-meshy-controls__tray-strip">
              {trayRefs.map((ref) => {
                const rurl = projectArtPreviewUrl(ref.relativePath);
                return (
                  <button
                    key={ref.id}
                    type="button"
                    className="bb-meshy-controls__tray-thumb"
                    title={`Use ${ref.title}`}
                    onClick={() => onPickFromTray(ref)}
                    onContextMenu={(event) => {
                      openFromEvent(event, [
                        {
                          id: 'use',
                          label: 'Use as Tripo Studio Reference',
                          onSelect: () => onPickFromTray(ref),
                        },
                        artMenuItem(ref),
                        {
                          id: 'remove',
                          label: 'Remove from Tray',
                          onSelect: () => removeGenerationReference(ref.id),
                        },
                      ]);
                    }}
                  >
                    {rurl ? (
                      <img src={rurl} alt="" draggable={false} onContextMenu={suppressNativeImageMenu} />
                    ) : '?'}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <div className="bb-meshy-controls__settings">
          <span className="bb-field-caption">Generation settings</span>

          {showPresets && (
            <>
              <label className="bb-field" {...helpProps('tripoMcp.category')}>
                <span className="bb-field-caption">Category</span>
                <select
                  className="bb-select"
                  value={isCharacter ? 'character' : 'prop'}
                  disabled={ui.busy}
                  onChange={(e) => tripoMcpSetFormValue('asset_category', e.target.value)}
                >
                  {TRIPO_MCP_ASSET_CATEGORIES.map((c) => (
                    <option key={c.id} value={c.id}>{c.label}</option>
                  ))}
                </select>
              </label>

              <label className="bb-field" {...helpProps('tripoMcp.preset')}>
                <span className="bb-field-caption">Preset</span>
                <select
                  className="bb-select"
                  value={generationPresetId}
                  disabled={ui.busy}
                  onChange={(e) => {
                    const preset = isCharacter
                      ? getTripoMcpCharacterPreset(e.target.value)
                      : getTripoMcpPropPreset(e.target.value);
                    if (preset) tripoMcpApplyPreset(preset);
                  }}
                >
                  {!generationPresetId && <option value="">Custom</option>}
                  {generationPresets.map((p) => (
                    <option key={p.id} value={p.id}>{p.label}</option>
                  ))}
                </select>
              </label>

              {isCharacter && (
                <>
                  <label className="bb-field" {...helpProps('tripoMcp.pose')}>
                    <span className="bb-field-caption">Pose</span>
                    <select
                      className="bb-select"
                      value={form.pose_mode || ''}
                      disabled={ui.busy}
                      onChange={(e) => tripoMcpSetFormValue('pose_mode', e.target.value)}
                    >
                      {TRIPO_POSE_MODES.map((p) => (
                        <option key={p.id || 'default'} value={p.id}>{p.label}</option>
                      ))}
                    </select>
                  </label>
                  {(form.pose_mode === 'tpose' || form.pose_mode === 'apose')
                    && (mode.id === 'image_to_model' || mode.id === 'multiview_to_model') && (
                    <div className="bb-muted bb-tripo-mcp-pose-warn" role="status">
                      Warning: Pose does not change Image / Multiview to 3D — the mesh
                      follows the reference. Switch Mode to Text to 3D for T/A-pose, or
                      use CLI Tripo Image to 3D (runs pose prep on the reference).
                    </div>
                  )}

                  <label className="bb-field" {...helpProps('tripo.characterAge')}>
                    <span className="bb-field-caption">Character Age</span>
                    <select
                      className="bb-select"
                      disabled={ui.busy}
                      value={form.character_age || 'adult'}
                      onChange={(e) => {
                        const age = e.target.value;
                        const meters = getCharacterStatureMeters(age, heightOverrides);
                        tripoMcpSetFormValue('character_age', age);
                        tripoMcpSetFormValue('character_height_meters', meters);
                        notify(`Character Age ${age} → eyes on mark (stature ${meters} m)`);
                      }}
                    >
                      {CHARACTER_HEIGHT_PRESETS.map((p) => (
                        <option key={p.id} value={p.id}>{p.label}</option>
                      ))}
                    </select>
                  </label>
                </>
              )}
            </>
          )}

          <label className="bb-field" {...helpProps('tripoMcp.mode')}>
            <span className="bb-field-caption">Mode</span>
            <select
              className="bb-select"
              value={mode.id}
              disabled={ui.busy}
              onChange={(e) => tripoMcpSetMode(e.target.value)}
            >
              {TRIPO_MCP_MODE_GROUPS.map((group) => (
                <optgroup key={group.id} label={group.label}>
                  {TRIPO_MCP_MODES.filter((m) => m.group === group.id).map((m) => (
                    <option key={m.id} value={m.id}>{m.label}</option>
                  ))}
                </optgroup>
              ))}
            </select>
          </label>

          {mode.needsPrompt && (
            <label className="bb-field" {...helpProps('tripoMcp.prompt')}>
              <span className="bb-field-caption">Prompt</span>
              <textarea
                className="bb-input bb-ai-prompt"
                rows={4}
                maxLength={1024}
                value={form.prompt || ''}
                disabled={ui.busy}
                onChange={(e) => tripoMcpSetFormValue('prompt', e.target.value)}
                placeholder="Describe the object or character"
              />
            </label>
          )}

          {mode.needsModel && (
            <p className="bb-muted">
              {meshReady
                ? `Studio model: ${ui.job?.modelId}`
                : 'This mode needs a staged Studio model. Run Text/Image/Multiview to 3D first.'}
            </p>
          )}

          <TripoMcpFormFields modeId={mode.id} formValues={form} disabled={ui.busy} />
        </div>
      </div>

      <div className="bb-meshy-controls__footer">
        <span className="bb-muted" title="Estimated cost of one Generate — not your Studio balance">
          {ui.busy && ui.job?.phase && ui.job.phase !== 'succeeded'
            ? (ui.job.progress != null
              ? `${ui.job.message || 'Generating…'} (${ui.job.progress}%)`
              : (ui.job.message || 'Generating…'))
            : (localCredits == null ? 'est. —' : `est. ≈ ${localCredits}`)}
        </span>
        <button type="button" className="bb-btn" disabled={ui.busy || !ui.connected} onClick={onEstimate}>
          Estimate
        </button>
        <button type="button" className="bb-btn bb-btn--primary" disabled={ui.busy || !ui.connected} onClick={onGenerate}>
          {ui.busy && ui.job?.phase && ui.job.phase !== 'succeeded' ? 'Working…' : 'Generate'}
        </button>
      </div>
    </div>
  );
}
