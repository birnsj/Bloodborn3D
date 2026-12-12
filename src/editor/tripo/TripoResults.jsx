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
import { TRIPO_RIG_SPECS } from '../../providers/tripo/tripoFormSchema.js';
import {
  CHARACTER_HEIGHT_PRESETS,
  characterHeightOverridesFromSettings,
  resolveCharacterStatureMeters,
} from '../../core/characterHeightPresets.js';
import {
  TRIPO_CHARACTER_HEIGHT_METERS,
  resolveTripoCharacterYawRadians,
} from '../../providers/tripo/tripoModels.js';
import { useEditorSettings } from '../EditorSettingsContext.jsx';
import { helpProps } from '../../ui/hoverHelp/helpProps.js';
import { MeshyModelPreview } from '../meshy/MeshyModelPreview.jsx';
import { PreviewMaterialMapsStrip } from '../meshy/PreviewMaterialMapsStrip.jsx';
import { tripoStagingPreviewUrl } from '../../io/tripoClient.js';
import {
  appliedPreviewSky,
  getPreviewSkyPrefs,
  setPreviewSkyPrefs,
  subscribePreviewSkyPrefs,
} from '../materials/previewSkyPrefs.js';
import {
  getTripoUiState,
  subscribeTripoUi,
  tripoAutoRig,
  tripoDiscardResult,
  tripoImportModel,
  tripoRefreshStagingJob,
  tripoSetCharacterAge,
  tripoSetCharacterHeightMeters,
  tripoSetFormValue,
} from './tripoUiStore.js';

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
 * Tripo Result Preview — same Meshy right-column chrome: measuring bar overlays,
 * Sky Box prefs, stage toolbar, import bar, Create Character, staging files.
 */
export function TripoResults() {
  const measuringRig = useSyncExternalStore(
    subscribeMeasuringRig,
    getMeasuringRigState,
    getMeasuringRigState,
  );
  const skyPrefs = useSyncExternalStore(
    subscribePreviewSkyPrefs,
    getPreviewSkyPrefs,
    getPreviewSkyPrefs,
  );
  const [ui, setUi] = useState(() => getTripoUiState());
  const [materialMaps, setMaterialMaps] = useState([]);
  const { notify, setStatus, selectAsset, refreshRegistry } = useAssetBrowser();
  const { prompt, confirm } = useEditorDialogs();
  const { openFromEvent } = useEditorContextMenu();
  const { patch, setWorkspace } = useLayout();
  const { settings } = useEditorSettings();
  const heightOverrides = characterHeightOverridesFromSettings(settings);

  useEffect(() => subscribeTripoUi(setUi), []);

  // Re-normalize oversized staged characters (height / facing) whenever Results mounts.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        await tripoRefreshStagingJob();
      } catch {
        /* keep current preview */
      }
      if (cancelled) return;
    })();
    return () => { cancelled = true; };
  }, []);

  const mode = getTripoMode(ui.mode);
  const job = ui.job;
  const hasSucceeded = job?.phase === 'succeeded';
  const hasPreview = Boolean(job?.modelUrl) && hasSucceeded;
  const hasModel = hasSucceeded && Boolean(job?.modelAbsolutePath || job?.modelUrl);
  const isCharacter = ui.formValues?.asset_category === 'character'
    || job?.estimate?.form?.asset_category === 'character'
    || job?.estimate?.mode === 'rig'
    || job?.estimate?.mode === 'retarget';
  const characterAge = ui.characterAge || 'adult';
  // Typed Height wins; otherwise Age + Settings eyes (the measuring mark).
  const charHeight = resolveCharacterStatureMeters({
    userSet: ui.characterHeightUserSet,
    userMeters: ui.characterHeightMeters,
    ageId: characterAge,
    settings: heightOverrides,
  }) || TRIPO_CHARACTER_HEIGHT_METERS;

  /** Residual only — same formula as Import / staging bake. Current sidecar → 0. */
  const previewYaw = !isCharacter
    ? 0
    : resolveTripoCharacterYawRadians({
      meshyFacingYaw: job?.meshyFacingYaw === true,
      meshyFacingYawVersion: job?.meshyFacingYawVersion,
    });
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
        heightMeters: isCharacter ? charHeight : null,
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
  }, [
    ui.prompt, ui.reference, prompt, setStatus, notify, refreshRegistry, selectAsset, patch,
    isCharacter, charHeight,
  ]);

  const onDiscard = useCallback(() => {
    tripoDiscardResult();
    setStatus('Tripo result discarded (imported assets kept)');
  }, [setStatus]);

  const onCreateCharacter = useCallback(async () => {
    try {
      let assetId = job?.importedAssetId;
      let assetName = job?.importedAssetName || null;
      let skinned = job?.importedHasSkinned === true;
      if (!assetId) {
        const result = await onImport();
        assetId = result?.asset?.id;
        assetName = result?.asset?.name || null;
        skinned = result?.asset?.meta?.hasSkinned === true;
      }
      if (!assetId) return;
      if (!skinned) {
        notify?.(
          'He is not in the Characters list because this mesh is not rigged. Run Auto-rig, then Import and Create Character.',
          { dialog: true },
        );
        return;
      }
      const name = await prompt('Character name', {
        title: 'Create Character',
        initialValue: assetName
          || ui.reference?.title
          || ui.prompt?.slice?.(0, 40)
          || 'Character',
      });
      if (!name) return;
      const { createCharacterFromMesh } = await import('../characters/characterActions.js');
      const character = await createCharacterFromMesh({
        meshAssetId: assetId,
        name,
        heightMeters: charHeight,
      });
      await setWorkspace?.('characters');
      setStatus(`Created character “${character.name}”`);
      notify?.(`Created character “${character.name}”`, { dialog: false });
    } catch (err) {
      notify(err.message || String(err), { dialog: true });
    }
  }, [
    job, ui.reference, ui.prompt, charHeight, onImport, prompt, setWorkspace, setStatus, notify,
  ]);

  const onAutoRig = useCallback(async () => {
    try {
      const form = ui.formValues || {};
      const spec = form.rig_spec || 'mixamo';
      const mixamoNote = spec === 'mixamo'
        ? ''
        : '\n\nSkeleton spec is not Mixamo. Animation library clips use Mixamo bone names — '
          + 'pick Spec = Mixamo for clip playback (Tripo-native will not match those clips).';
      const ok = await confirm(
        `Spend approximately ${rigCredits} Tripo API credits on Auto-rig?\n\n`
        + 'Runs a free Rig check first, then Auto rig (API credits).\n'
        + `Rig type: ${form.rig_type || 'biped'}\n`
        + `Spec: ${spec}\n`
        + `Rig model: ${form.rig_model || 'v3.0'}\n`
        + `Output: ${form.out_format || 'glb'}`
        + mixamoNote
        + '\n\nRequires a clear character/creature mesh. This will not auto-retry if it fails.',
        {
          title: 'Approve Tripo Auto-rig',
          confirmLabel: 'Auto-rig',
          tone: 'warning',
        },
      );
      if (!ok) return;
      setStatus('Tripo Auto-rig…');
      await tripoAutoRig({ confirmSpend: true });
      setStatus('Tripo Auto-rig finished');
      notify?.('Tripo Auto-rig finished', { dialog: false });
    } catch (err) {
      notify(err.message || String(err), { dialog: true });
    }
  }, [confirm, notify, setStatus, ui.formValues, rigCredits]);

  const openResultsMenu = useCallback((e) => {
    openFromEvent(e, [
      {
        id: 'import',
        label: 'Import Model',
        disabled: !hasModel || ui.busy,
        onSelect: () => { void onImport(); },
      },
      {
        id: 'select-imported',
        label: 'Select Imported Asset',
        disabled: !job?.importedAssetId,
        onSelect: () => {
          if (job?.importedAssetId) {
            selectAsset?.(job.importedAssetId);
            patch?.({ contentFolder: 'Project Content/Meshes' });
            setStatus(`Selected ${job.importedAssetId}`);
          }
        },
      },
      {
        id: 'open-ref',
        label: 'Open Source Reference',
        disabled: !ui.reference?.previewUrl,
        onSelect: () => {
          if (ui.reference?.previewUrl && typeof window !== 'undefined') {
            window.open(ui.reference.previewUrl, '_blank', 'noopener,noreferrer');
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
            modelYawRadians={previewYaw}
            enableSkyBox
            enableRigOverlay
            rigChrome={false}
            showRig={measuringRig.showRig}
            classicOrbit={measuringRig.classicOrbit}
            sky={appliedPreviewSky(skyPrefs)}
            onSkyChange={(sky) => setPreviewSkyPrefs({ sky })}
            skyRotation={skyPrefs.skyRotation}
            onSkyRotationChange={(skyRotation) => setPreviewSkyPrefs({ skyRotation })}
            enableScaleMarks
            scaleMarksChrome={false}
            showScaleMarks={measuringRig.show}
            fitStandingHeightMeters={isCharacter ? charHeight : null}
            showMaterialMaps={false}
            onMaterialMaps={setMaterialMaps}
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
          title={hasModel && !hasPreview
            ? 'Import expects a GLB. Quad/FBX results should auto-convert; otherwise run Convert to GLB (triangles).'
            : undefined}
        >
          Import Model
        </button>
        {hasModel && (
          <>
            {isCharacter && (
              <label className="bb-field bb-meshy-results__rig-height">
                <span className="bb-field-caption">Age</span>
                <select
                  className="bb-select"
                  disabled={ui.busy}
                  value={ui.characterAge || 'adult'}
                  onChange={(e) => tripoSetCharacterAge(e.target.value, heightOverrides)}
                >
                  {CHARACTER_HEIGHT_PRESETS.map((p) => (
                    <option key={p.id} value={p.id}>{p.label}</option>
                  ))}
                </select>
              </label>
            )}
            <label className="bb-field bb-meshy-results__rig-height">
              <span className="bb-field-caption">Height (m)</span>
              <ScrubNumberInput
                className="bb-input"
                min={0.1}
                max={10}
                step={0.05}
                disabled={ui.busy}
                value={charHeight}
                onChange={(v) => tripoSetCharacterHeightMeters(v)}
              />
            </label>
            <label
              className="bb-field bb-meshy-results__rig-height"
              {...helpProps('tripo.autoRig.spec')}
            >
              <span className="bb-field-caption">Skeleton spec</span>
              <select
                className="bb-select"
                disabled={ui.busy}
                value={ui.formValues?.rig_spec || 'mixamo'}
                onChange={(e) => tripoSetFormValue('rig_spec', e.target.value)}
              >
                {TRIPO_RIG_SPECS.map((s) => (
                  <option key={s.id} value={s.id}>{s.label}</option>
                ))}
              </select>
            </label>
            <button
              type="button"
              className="bb-btn"
              disabled={ui.busy || !job?.modelAbsolutePath}
              onClick={() => { void onAutoRig(); }}
              {...helpProps('tripo.autoRig')}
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

      {hasSucceeded && (
        <PreviewMaterialMapsStrip
          maps={materialMaps}
          collapsible
          defaultOpen={false}
          summary="Material maps"
        />
      )}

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
                  ) : (
                    <span>{file}</span>
                  )}
                </li>
              );
            })}
          </ul>
        </details>
      )}

      {hasSucceeded && (
        <details className="bb-meshy-results__meta">
          <summary>Generation details</summary>
          <dl>
            <div>
              <dt>Mode</dt>
              <dd>{mode.label}</dd>
            </div>
            <div>
              <dt>Model</dt>
              <dd>{ui.model}</dd>
            </div>
            <div>
              <dt>Category</dt>
              <dd>{isCharacter ? 'Character' : 'Object'}</dd>
            </div>
            {isCharacter && (
              <div>
                <dt>Pose</dt>
                <dd>{ui.formValues?.pose_mode || 'Default'}</dd>
              </div>
            )}
            {ui.prompt && (
              <div>
                <dt>Prompt</dt>
                <dd>{ui.prompt}</dd>
              </div>
            )}
            {job?.estimate?.credits != null && (
              <div>
                <dt>Credits</dt>
                <dd>{job.estimate.credits}</dd>
              </div>
            )}
          </dl>
        </details>
      )}

    </div>
  );
}
