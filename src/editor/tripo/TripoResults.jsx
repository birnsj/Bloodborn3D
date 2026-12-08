import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import {
  getMeasuringRigState,
  subscribeMeasuringRig,
} from '../layout/measuringRigStore.js';
import { useAssetBrowser } from '../assets/AssetBrowserContext.jsx';
import { useEditorDialogs } from '../../ui/dialogs/EditorDialogContext.jsx';
import { useEditorContextMenu } from '../../ui/contextMenu/EditorContextMenu.jsx';
import { ScrubNumberInput } from '../../ui/ScrubNumberInput.jsx';
import { useLayout } from '../layout/LayoutContext.jsx';
import { pickAiAssetDestination } from '../aiAssets/aiAssetDestinationPrompt.js';
import { getTripoMode } from '../../providers/tripo/tripoModes.js';
import { MeshyModelPreview } from '../meshy/MeshyModelPreview.jsx';
import { tripoStagingPreviewUrl } from '../../io/tripoClient.js';
import {
  getTripoUiState,
  subscribeTripoUi,
  tripoAutoRig,
  tripoDiscardResult,
  tripoImportModel,
} from './tripoUiStore.js';

const DEFAULT_CHAR_HEIGHT_M = 1.7;

function describePhase(ui) {
  switch (ui.phase) {
    case 'connecting': return 'Connecting…';
    case 'ready': return 'Ready';
    case 'estimating': return 'Estimating…';
    case 'estimated': return 'Estimated';
    case 'submitting': return 'Generating…';
    case 'completed': return ui.job ? 'Succeeded' : 'Completed';
    case 'failed': return ui.error || 'Failed';
    default: return 'Idle';
  }
}

/**
 * Tripo Result Preview — Meshy right-column layout: stage, import bar, Create Character,
 * staging file list, generation details.
 */
export function TripoResults() {
  const measuringRig = useSyncExternalStore(
    subscribeMeasuringRig,
    getMeasuringRigState,
    getMeasuringRigState,
  );
  const [ui, setUi] = useState(() => getTripoUiState());
  const [charHeight, setCharHeight] = useState(DEFAULT_CHAR_HEIGHT_M);
  const { notify, setStatus, selectAsset, refreshRegistry } = useAssetBrowser();
  const { prompt, confirm } = useEditorDialogs();
  const { openFromEvent } = useEditorContextMenu();
  const { patch, setWorkspace } = useLayout();

  useEffect(() => subscribeTripoUi(setUi), []);

  const mode = getTripoMode(ui.mode);
  const job = ui.job;
  const hasSucceeded = job?.phase === 'succeeded';
  const hasPreview = Boolean(job?.modelUrl) && hasSucceeded;
  const hasModel = hasSucceeded && Boolean(job?.modelAbsolutePath || job?.modelUrl);
  const isCharacter = ui.formValues?.asset_category === 'character';
  const phaseLabel = describePhase(ui);
  const files = Array.isArray(job?.files) ? job.files : [];
  const rigCredits = getTripoMode('rig').credits ?? 25;

  const onImport = useCallback(async () => {
    try {
      const name = await prompt('Asset name', {
        title: 'Import Tripo Model',
        initialValue: ui.prompt?.slice?.(0, 40) || ui.reference?.title || 'Tripo Model',
      });
      if (!name) return;
      const dest = await pickAiAssetDestination({
        title: 'Import Tripo model',
        kindRoot: 'Project Content/Meshes',
        packageName: name,
        hasCompanions: true,
      });
      if (!dest) return;
      setStatus('Importing Tripo GLB into Content Browser…');
      const result = await tripoImportModel({
        name,
        folder: dest.primaryFolder,
        textureFolder: dest.textureFolder,
      });
      await refreshRegistry?.();
      if (result?.asset?.id) {
        selectAsset?.(result.asset.id);
        patch?.({ contentFolder: dest.primaryFolder });
      }
      setStatus(`Imported mesh ${result?.asset?.id || ''}`);
      notify?.(`Imported “${result?.asset?.name || name}”`, { dialog: false });
      return result;
    } catch (err) {
      notify(err.message || String(err), { dialog: true });
      return null;
    }
  }, [ui.prompt, ui.reference, prompt, setStatus, notify, refreshRegistry, selectAsset, patch]);

  const onDiscard = useCallback(() => {
    tripoDiscardResult();
    setStatus('Tripo result discarded (imported assets kept)');
  }, [setStatus]);

  const onCreateCharacter = useCallback(async () => {
    try {
      let assetId = job?.importedAssetId;
      if (!assetId) {
        const result = await onImport();
        assetId = result?.asset?.id;
      }
      if (!assetId) return;
      const { createCharacterFromMesh } = await import('../characters/characterActions.js');
      const character = await createCharacterFromMesh({
        meshAssetId: assetId,
        name: ui.reference?.title || ui.prompt?.slice?.(0, 40) || 'Character',
        heightMeters: charHeight,
      });
      await setWorkspace?.('characters');
      setStatus(`Created character “${character.name}”`);
      notify?.(`Created character “${character.name}”`, { dialog: false });
    } catch (err) {
      notify(err.message || String(err), { dialog: true });
    }
  }, [job, ui.reference, ui.prompt, charHeight, onImport, setWorkspace, setStatus, notify]);

  const onAutoRig = useCallback(async () => {
    try {
      const form = ui.formValues || {};
      const ok = await confirm(
        `Spend approximately ${rigCredits} Tripo API credits on Auto-rig?\n\n`
        + 'Runs a free Rig check first, then Auto rig (API credits).\n'
        + `Rig type: ${form.rig_type || 'biped'}\n`
        + `Spec: ${form.rig_spec || 'tripo'}\n`
        + `Rig model: ${form.rig_model || 'v3.0'}\n`
        + `Output: ${form.out_format || 'glb'}\n`
        + '\nRequires a clear character/creature mesh. This will not auto-retry if it fails.',
        {
          title: 'Approve Tripo Auto-rig',
          confirmLabel: 'Auto-rig',
          tone: 'warning',
        },
      );
      if (!ok) return;
      setStatus('Tripo Rig check…');
      await tripoAutoRig({ confirmSpend: true });
      setStatus('Tripo Auto-rig finished');
    } catch (err) {
      notify(err.message || String(err), { dialog: true });
    }
  }, [confirm, notify, setStatus, ui.formValues, rigCredits]);

  const openResultsMenu = useCallback((event) => {
    openFromEvent(event, [
      {
        id: 'import',
        label: 'Import Model',
        disabled: !hasModel || ui.busy,
        onSelect: () => { onImport(); },
      },
      {
        id: 'inspect',
        label: 'Inspect Model',
        disabled: !hasModel,
        onSelect: () => {
          setStatus(hasModel
            ? `Tripo staging ${job.stagingId || ''} · ${job.files?.length || 0} file(s)`
            : 'No model');
        },
      },
      {
        id: 'show-browser',
        label: 'Show in Asset Browser',
        disabled: !job?.importedAssetId,
        onSelect: () => {
          if (job?.importedAssetId) {
            selectAsset?.(job.importedAssetId);
            patch?.({ contentFolder: 'Project Content/Meshes', workspace: 'level' });
          }
        },
      },
      {
        id: 'open-ref',
        label: 'Open Source Reference',
        disabled: !ui.reference?.previewUrl,
        onSelect: () => {
          if (ui.reference?.previewUrl) {
            window.open(ui.reference.previewUrl, '_blank', 'noopener');
          }
        },
      },
      { id: 'sep', separator: true },
      {
        id: 'discard',
        label: 'Discard Result',
        danger: true,
        disabled: !job,
        onSelect: () => { onDiscard(); },
      },
    ]);
  }, [
    openFromEvent, hasModel, ui.busy, ui.reference, job, onImport, onDiscard,
    setStatus, selectAsset, patch,
  ]);

  return (
    <div className="bb-meshy-results">
      <div className="bb-meshy-results__toolbar">
        <span className="bb-field-caption">Status</span>
        <span className={`bb-meshy-results__phase${ui.phase === 'failed' ? ' is-bad' : ''}`}>
          {phaseLabel}
        </span>
        <span className="bb-muted">{mode.label}</span>
      </div>

      <div
        className="bb-meshy-results__stage"
        onContextMenu={openResultsMenu}
      >
        {hasPreview ? (
          <MeshyModelPreview
            url={job.modelUrl}
            referenceUrl={ui.reference?.previewUrl || null}
            enableSkyBox
            enableRigOverlay
            rigChrome={false}
            showRig={measuringRig.showRig}
            showSkyRig={measuringRig.showSkyRig}
            enableScaleMarks
            scaleMarksChrome={false}
            showScaleMarks={measuringRig.show}
          />
        ) : (
          <div className="bb-muted bb-meshy-results__empty">
            {ui.phase === 'submitting'
              ? 'Generating 3D model…'
              : hasModel
                ? 'Mesh is staged (non-GLB). Convert to GLB to preview, or Import if supported.'
                : 'Generate a Tripo result to preview the GLB here.'}
          </div>
        )}
      </div>

      <div className="bb-meshy-results__bar">
        <button
          type="button"
          className="bb-btn bb-btn--primary"
          disabled={!hasPreview || ui.busy}
          onClick={onImport}
          title={hasModel && !hasPreview ? 'Import expects a GLB. Convert to GLB first.' : undefined}
        >
          Import Model
        </button>
        {hasModel && (
          <>
            <label className="bb-field bb-meshy-results__rig-height">
              <span className="bb-field-caption">Height (m)</span>
              <ScrubNumberInput
                className="bb-input"
                min={0.1}
                max={10}
                step={0.05}
                disabled={ui.busy}
                value={charHeight}
                onChange={(v) => setCharHeight(v)}
              />
            </label>
            <button
              type="button"
              className="bb-btn"
              disabled={ui.busy || !job?.modelAbsolutePath}
              onClick={() => { void onAutoRig(); }}
            >
              Auto-rig…
            </button>
            <button
              type="button"
              className="bb-btn"
              disabled={ui.busy}
              onClick={() => { void onCreateCharacter(); }}
            >
              Create Character
            </button>
          </>
        )}
        <button
          type="button"
          className="bb-btn bb-btn--ghost"
          disabled={!job}
          onClick={onDiscard}
        >
          Discard
        </button>
        {job?.stagingId && (
          <span className="bb-muted" title="Tripo staging id">
            Stage
            {' '}
            {String(job.stagingId).slice(0, 8)}
            …
          </span>
        )}
        {job?.importedAssetId && (
          <span className="bb-muted">
            Imported
            {' '}
            {job.importedAssetId}
          </span>
        )}
      </div>

      {hasSucceeded && files.length > 0 && (
        <details className="bb-meshy-results__staging">
          <summary>Staging files</summary>
          <p className="bb-muted">
            Local
            {' '}
            <code>.tripo-staging</code>
            {' '}
            outputs for this job. Prefer Import Model for Content Browser.
          </p>
          <ul className="bb-tripo-results__files">
            {files.map((file) => {
              const rel = job.modelRelativePath && file === job.modelRelativePath.split('/').slice(1).join('/')
                ? job.modelRelativePath
                : (job.stagingId ? `${job.stagingId}/${file}` : file);
              const isGlb = /\.glb$/i.test(file);
              const href = isGlb || /\.(png|jpe?g|webp)$/i.test(file)
                ? tripoStagingPreviewUrl(rel)
                : null;
              return (
                <li key={file}>
                  {href ? (
                    <a href={href} target="_blank" rel="noreferrer">{file}</a>
                  ) : file}
                </li>
              );
            })}
          </ul>
        </details>
      )}

      {(job || ui.estimate) && (
        <details className="bb-meshy-results__meta">
          <summary>Generation details</summary>
          <dl className="bb-openart-meta">
            {job?.stagingId && (
              <>
                <dt>Staging</dt>
                <dd>{job.stagingId}</dd>
              </>
            )}
            <dt>Mode</dt>
            <dd>{mode.label}</dd>
            <dt>Model</dt>
            <dd>{ui.model}</dd>
            <dt>Category</dt>
            <dd>{isCharacter ? 'Character' : 'Object'}</dd>
            {isCharacter && (
              <>
                <dt>Pose</dt>
                <dd>{ui.formValues?.pose_mode || 'Default'}</dd>
              </>
            )}
            {ui.estimate?.credits != null && (
              <>
                <dt>Credits (est.)</dt>
                <dd>{ui.estimate.credits}</dd>
              </>
            )}
            {ui.prompt && (
              <>
                <dt>Prompt</dt>
                <dd>{ui.prompt}</dd>
              </>
            )}
            {ui.reference?.title && (
              <>
                <dt>Reference</dt>
                <dd>{ui.reference.title}</dd>
              </>
            )}
            {job?.argv && (
              <>
                <dt>CLI argv</dt>
                <dd><code>{job.argv.join(' ')}</code></dd>
              </>
            )}
          </dl>
        </details>
      )}
    </div>
  );
}
