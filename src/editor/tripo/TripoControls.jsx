import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAssetBrowser } from '../assets/AssetBrowserContext.jsx';
import { useEditorDialogs } from '../../ui/dialogs/EditorDialogContext.jsx';
import {
  suppressNativeImageMenu,
  useEditorContextMenu,
} from '../../ui/contextMenu/EditorContextMenu.jsx';
import {
  getAiAssetsUiState,
  removeGenerationReference,
  subscribeAiAssetsUi,
} from '../aiAssets/aiAssetsUiStore.js';
import { projectArtPreviewUrl } from '../projectArt/projectArtStore.js';
import { openProjectArtFloat } from '../projectArt/projectArtFloatStore.js';
import { TRIPO_MODES, getTripoMode } from '../../providers/tripo/tripoModes.js';
import { TRIPO_MODELS } from '../../providers/tripo/tripoModels.js';
import {
  TRIPO_ASSET_CATEGORIES,
  TRIPO_POSE_MODES,
} from '../../providers/tripo/tripoFormSchema.js';
import { uploadTripoReference } from '../../io/tripoClient.js';
import {
  getTripoUiState,
  subscribeTripoUi,
  tripoApplyPreset,
  tripoClearReference,
  tripoConnect,
  tripoEstimate,
  tripoGenerate,
  tripoLogin,
  tripoSetFormValue,
  tripoSetMode,
  tripoSetModel,
  tripoSetPrompt,
  tripoSetReference,
  tripoTopup,
  tripoUploadReferenceFile,
} from './tripoUiStore.js';
import { TripoFormFields } from './TripoFormFields.jsx';
import './tripo.css';
const MODE_GROUPS = [
  { id: 'generation', label: 'Generation' },
  { id: 'processing', label: 'Processing' },
  { id: 'animation', label: 'Animation' },
];

/**
 * Tripo generation controls — same chrome as Meshy (status, reference, settings, sticky footer),
 * with Tripo Mode / Model / Prompt / texture fields.
 */
export function TripoControls() {
  const [ui, setUi] = useState(() => getTripoUiState());
  const [aiUi, setAiUi] = useState(() => getAiAssetsUiState());
  const { notify, setStatus } = useAssetBrowser();
  const { confirm } = useEditorDialogs();
  const { openFromEvent } = useEditorContextMenu();
  const fileRef = useRef(null);
  const connectedRef = useRef(false);

  useEffect(() => subscribeTripoUi(setUi), []);
  useEffect(() => subscribeAiAssetsUi(setAiUi), []);
  useEffect(() => {
    if (connectedRef.current) return undefined;
    connectedRef.current = true;
    tripoConnect().catch(() => {});
    return undefined;
  }, []);

  const mode = useMemo(() => getTripoMode(ui.mode), [ui.mode]);
  const form = ui.formValues || {};
  const assetCategory = form.asset_category === 'character' ? 'character' : 'prop';
  const isCharacter = assetCategory === 'character';
  const trayRefs = aiUi.generationReferences || [];
  const connected = Boolean(ui.status?.ok);
  const cliMissing = ui.errorCode === 'CLI_MISSING' || ui.status?.code === 'CLI_MISSING';
  const balance = ui.status?.account?.balance;
  const statusLabel = useMemo(() => {
    if (cliMissing) return 'CLI missing';
    if (ui.errorCode === 'AUTH_FAILED' || ui.status?.code === 'AUTH_FAILED') return 'Not authenticated';
    if (ui.phase === 'connecting') return 'Connecting…';
    if (connected) return 'Connected';
    if (ui.phase === 'failed' && ui.error) return 'Error';
    return 'Unknown';
  }, [cliMissing, ui.errorCode, ui.status?.code, ui.phase, connected, ui.error]);

  const needsPrompt = Boolean(mode.needsPrompt);
  const needsImage = Boolean(mode.needsImage);
  const needsModel = Boolean(mode.needsModel);
  const meshReady = Boolean(ui.meshInput?.absolutePath || ui.job?.modelAbsolutePath);
  const canEstimate = connected
    && !ui.busy
    && (!needsPrompt || Boolean(ui.prompt?.trim()))
    && (!needsImage || Boolean(ui.reference?.absolutePath))
    && (!needsModel || meshReady);

  const onPickFromTray = useCallback(async (ref) => {
    try {
      setStatus('Preparing Tripo reference…');
      const url = projectArtPreviewUrl(ref.relativePath);
      const res = await fetch(url);
      const blob = await res.blob();
      const file = new File([blob], `${ref.title || 'reference'}.png`, { type: blob.type || 'image/png' });
      const uploaded = await uploadTripoReference(file);
      tripoSetReference({
        stagingPath: uploaded.relativePath,
        absolutePath: uploaded.absolutePath,
        previewUrl: uploaded.previewUrl,
        title: ref.title,
        source: 'project-art',
      });
      setStatus(`Tripo reference: ${ref.title}`);
    } catch (err) {
      notify(err.message || String(err));
    }
  }, [notify, setStatus]);

  const openReferencePreview = useCallback((armRegion = false) => {
    const ref = ui.reference;
    if (!ref?.previewUrl) return;
    openProjectArtFloat({
      id: 'tripo-reference',
      title: ref.title || 'Reference',
      imageUrl: ref.previewUrl,
      context: 'tripo',
    }, { armRegion });
  }, [ui.reference]);

  const onEstimate = useCallback(async () => {
    try {
      const estimate = await tripoEstimate();
      const label = estimate.credits == null ? 'not listed' : `${estimate.credits} credits`;
      setStatus(`Tripo estimate: ${label}`);
    } catch (err) {
      notify(err.message || String(err));
    }
  }, [notify, setStatus]);

  const onGenerate = useCallback(async () => {
    try {
      let estimate = ui.estimate;
      if (!estimate?.estimateId) {
        estimate = await tripoEstimate();
      }
      const credits = estimate?.credits;
      const cost = credits == null ? 'an unpublished list price' : `${credits} credits`;
      const ok = await confirm(
        `Spend approximately ${cost} on one Tripo ${mode.label} task?\n\n`
        + `Mode: ${mode.label}\nModel: ${ui.model}\n`
        + `Category: ${isCharacter ? 'Character' : 'Object'}\n`
        + (isCharacter && form.pose_mode ? `Pose: ${form.pose_mode}\n` : '')
        + (ui.prompt ? `Prompt: ${ui.prompt.slice(0, 120)}\n` : '')
        + '\nThis will not auto-retry if it fails.',
        {
          title: 'Approve Tripo spend',
          confirmLabel: 'Generate',
          tone: 'warning',
        },
      );
      if (!ok) return;
      setStatus(`Submitting Tripo ${mode.label}…`);
      await tripoGenerate({ confirmSpend: true });
      setStatus('Tripo generation finished');
    } catch (err) {
      notify(err.message || String(err));
    }
  }, [ui.estimate, ui.model, ui.prompt, mode, form.pose_mode, isCharacter, confirm, notify, setStatus]);

  return (
    <div className="bb-meshy-controls">
      <div className="bb-meshy-controls__scroll">
        <div className="bb-openart__status-row">
          <span className={`bb-openart__pill${connected ? ' is-ok' : ' is-bad'}`}>
            <span className="bb-openart__pill-dot" aria-hidden />
            {statusLabel}
          </span>
          <span className="bb-muted">
            {balance != null
              ? `${Number(balance).toLocaleString()} API credits`
              : '— credits'}
          </span>
          {!connected && (
            <button
              type="button"
              className="bb-btn"
              disabled={ui.busy}
              onClick={() => {
                if (cliMissing) {
                  notify('Tripo CLI is not installed. Run: npm install -g tripo-cli, then Log in again.');
                  return;
                }
                tripoLogin()
                  .then((res) => {
                    if (res?.verificationUrl && typeof window !== 'undefined') {
                      window.open(res.verificationUrl, '_blank', 'noopener,noreferrer');
                    }
                    notify(res.message || 'Finish Tripo sign-in, then Refresh.');
                  })
                  .catch((err) => notify(err.message));
              }}
            >
              Log in
            </button>
          )}
          <button
            type="button"
            className="bb-btn bb-btn--ghost"
            disabled={ui.busy}
            onClick={() => tripoConnect().catch((err) => notify(err.message))}
          >
            Refresh
          </button>
          {connected && (
            <button
              type="button"
              className="bb-btn bb-btn--ghost"
              disabled={ui.busy}
              onClick={() => {
                tripoTopup()
                  .then((res) => {
                    if (res?.url && typeof window !== 'undefined') {
                      window.open(res.url, '_blank', 'noopener,noreferrer');
                    }
                    notify(res.message || 'Buy Tripo API credits, then Refresh.');
                  })
                  .catch((err) => notify(err.message));
              }}
            >
              Top up API…
            </button>
          )}
        </div>

        {connected && Number(balance) === 0 && (
          <div className="bb-meshy-controls__login-hint" role="status">
            Your Tripo API credit pool is empty. Studio monthly credits do not fund the CLI.
            Use Top up API…, claim any API bonus on Tripo’s site, then Refresh.
          </div>
        )}
        {ui.loginDevice?.userCode && !connected && (
          <div className="bb-meshy-controls__login-hint" role="status">
            <div>
              Paste this code into the Tripo browser page (not the terminal):
              {' '}
              <strong className="bb-meshy-controls__login-code">{ui.loginDevice.userCode}</strong>
            </div>
            <div className="bb-muted">
              Page:
              {' '}
              <a
                href={ui.loginDevice.verificationUrl}
                target="_blank"
                rel="noreferrer"
              >
                developers.tripo3d.ai/cli-auth
              </a>
              . After Authorize, click Refresh.
            </div>
          </div>
        )}

        {ui.error && (
          <div className="bb-openart__error" role="alert">
            {ui.errorCode ? `[${ui.errorCode}] ` : ''}
            {ui.error}
          </div>
        )}

        <div className="bb-meshy-controls__ref">
          <span className="bb-field-caption">
            {needsImage ? 'Reference image' : 'Reference image (optional for this mode)'}
          </span>
          <div className="bb-meshy-controls__ref-stage">
            {ui.reference?.previewUrl ? (
              <img
                src={ui.reference.previewUrl}
                alt={ui.reference.title || 'Reference'}
                title="Double-click to open the large preview"
                draggable={false}
                onDoubleClick={() => openReferencePreview(false)}
                onContextMenu={(event) => {
                  openFromEvent(event, [
                    {
                      id: 'clear',
                      label: 'Remove Reference',
                      onSelect: () => tripoClearReference(),
                    },
                  ]);
                }}
              />
            ) : (
              <div className="bb-muted">
                {needsImage
                  ? 'Select a Project Art image, tray reference, or import a file.'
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
            <button
              type="button"
              className="bb-btn bb-btn--ghost"
              disabled={ui.busy || !ui.reference?.previewUrl}
              onClick={() => openReferencePreview(true)}
            >
              Select Region
            </button>
            <button
              type="button"
              className="bb-btn bb-btn--ghost"
              disabled={ui.busy || !ui.reference}
              onClick={() => tripoClearReference()}
            >
              Remove
            </button>
            <button
              type="button"
              className="bb-btn bb-btn--ghost"
              disabled={ui.busy}
              onClick={() => tripoApplyPreset(isCharacter ? 'character' : 'prop')}
            >
              {isCharacter ? 'Character Preset' : 'Object Preset'}
            </button>
          </div>
          {needsPrompt && (
            <label className="bb-field bb-meshy-controls__prompt">
              <span className="bb-field-caption">Prompt</span>
              <textarea
                className="bb-input bb-meshy-controls__prompt-input"
                rows={4}
                value={ui.prompt}
                disabled={ui.busy}
                onChange={(e) => tripoSetPrompt(e.target.value)}
                placeholder="Describe the asset to generate…"
              />
            </label>
          )}
          <input
            ref={fileRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            hidden
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = '';
              if (file) {
                tripoUploadReferenceFile(file).catch((err) => notify(err.message));
              }
            }}
          />
        </div>

        {trayRefs.length > 0 && (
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
                          label: 'Use as Tripo Reference',
                          onSelect: () => onPickFromTray(ref),
                        },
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

          <label className="bb-field">
            <span className="bb-field-caption">Category</span>
            <select
              className="bb-select"
              value={assetCategory}
              disabled={ui.busy}
              onChange={(e) => tripoSetFormValue('asset_category', e.target.value)}
            >
              {TRIPO_ASSET_CATEGORIES.map((c) => (
                <option key={c.id} value={c.id}>{c.label}</option>
              ))}
            </select>
          </label>

          {isCharacter && (
            <>
              <label className="bb-field">
                <span className="bb-field-caption">Pose</span>
                <select
                  className="bb-select"
                  value={form.pose_mode || ''}
                  disabled={ui.busy}
                  onChange={(e) => tripoSetFormValue('pose_mode', e.target.value)}
                >
                  {TRIPO_POSE_MODES.map((p) => (
                    <option key={p.id || 'default'} value={p.id}>{p.label}</option>
                  ))}
                </select>
              </label>

              <label className="bb-field bb-field--row">
                <input
                  type="checkbox"
                  checked={form.include_objects !== false}
                  disabled={ui.busy}
                  onChange={(e) => tripoSetFormValue('include_objects', e.target.checked)}
                />
                <span className="bb-field-caption">Include objects (weapons / held props)</span>
              </label>
              <p className="bb-muted">
                Tripo builds from the reference. Leave Include objects on when weapons should stay
                in the mesh; turn it off as a reminder to use a character-only sketch.
              </p>
            </>
          )}

          <label className="bb-field">
            <span className="bb-field-caption">Mode</span>
            <select
              className="bb-select"
              value={ui.mode}
              disabled={ui.busy}
              onChange={(e) => tripoSetMode(e.target.value)}
            >
              {MODE_GROUPS.map((group) => (
                <optgroup key={group.id} label={group.label}>
                  {TRIPO_MODES.filter((m) => m.group === group.id).map((m) => (
                    <option key={m.id} value={m.id}>{m.label}</option>
                  ))}
                </optgroup>
              ))}
            </select>
          </label>

          {!needsModel && (
            <label className="bb-field">
              <span className="bb-field-caption">Model</span>
              <select
                className="bb-select"
                value={ui.model}
                disabled={ui.busy}
                onChange={(e) => tripoSetModel(e.target.value)}
              >
                {TRIPO_MODELS.map((m) => (
                  <option key={m.id} value={m.id}>{m.label}</option>
                ))}
              </select>
            </label>
          )}

          {needsModel && (
            <p className="bb-muted">
              {meshReady
                ? `Mesh input: ${ui.meshInput?.title || ui.job?.modelRelativePath || 'staged GLB'}`
                : 'This mode needs a staged mesh. Generate Image/Text to 3D first, or use Auto-rig on a result.'}
            </p>
          )}

          <TripoFormFields
            modeId={ui.mode}
            formValues={form}
            disabled={ui.busy}
          />

          <p className="bb-muted">
            Estimated cost:
            {' '}
            <strong>
              {ui.estimate?.credits == null
                ? (mode.credits == null ? 'not listed' : mode.credits)
                : ui.estimate.credits}
            </strong>
            {' '}
            credits
            {ui.estimate?.note ? ` — ${ui.estimate.note}` : ''}.
          </p>
        </div>
      </div>

      <div className="bb-meshy-controls__footer">
        <button
          type="button"
          className="bb-btn"
          disabled={!canEstimate}
          onClick={onEstimate}
        >
          Estimate
        </button>
        <button
          type="button"
          className="bb-btn bb-btn--primary"
          disabled={!canEstimate || !ui.estimate || ui.estimate.spent}
          onClick={onGenerate}
        >
          {ui.phase === 'submitting' ? 'Generating…' : 'Generate…'}
        </button>
      </div>
    </div>
  );
}
