import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import {
  getMeasuringRigState,
  subscribeMeasuringRig,
} from '../layout/measuringRigStore.js';
import { useAssetBrowser } from '../assets/AssetBrowserContext.jsx';
import { useEditorDialogs } from '../../ui/dialogs/EditorDialogContext.jsx';
import { useEditorContextMenu } from '../../ui/contextMenu/EditorContextMenu.jsx';
import { helpProps, tutorialProps } from '../../ui/hoverHelp/helpProps.js';
import { ScrubNumberInput } from '../../ui/ScrubNumberInput.jsx';
import { useLayout } from '../layout/LayoutContext.jsx';
import { pickAiAssetDestination } from '../aiAssets/aiAssetDestinationPrompt.js';
import {
  CHARACTER_HEIGHT_PRESETS,
  characterHeightOverridesFromSettings,
  resolveCharacterStatureMeters,
} from '../../core/characterHeightPresets.js';
import { useEditorSettings } from '../EditorSettingsContext.jsx';
import {
  getMeshyUiState,
  meshyAutoRig,
  meshyDiscardResult,
  meshyImportModel,
  meshyLocalRigCredits,
  meshySetCharacterAge,
  meshySetRigHeight,
  meshySummarizeRigSettings,
  subscribeMeshyUi,
} from './meshyUiStore.js';
import { MESHY_RIG_DEFAULT_HEIGHT_METERS } from '../../providers/meshy/meshyRigging.js';
import { MeshyModelPreview } from './MeshyModelPreview.jsx';
import {
  appliedPreviewSky,
  getPreviewSkyPrefs,
  setPreviewSkyPrefs,
  subscribePreviewSkyPrefs,
} from '../materials/previewSkyPrefs.js';
import {
  fetchMeshyTextureMaps,
  importMeshyTextureMaps,
  requestMeshyTextureMapDownload,
} from '../../io/meshyClient.js';
import { MeshyStagingBrowser } from './MeshyStagingBrowser.jsx';
import { PreviewMaterialMapsStrip } from './PreviewMaterialMapsStrip.jsx';

/**
 * Meshy results / preview / import (right column).
 */
export function MeshyResults() {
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
  const [ui, setUi] = useState(() => getMeshyUiState());
  const [mapsBusy, setMapsBusy] = useState(false);
  const [mapsNote, setMapsNote] = useState('');
  const [materialMaps, setMaterialMaps] = useState([]);
  const { notify, setStatus, selectAsset, refreshRegistry } = useAssetBrowser();
  const { prompt, confirm } = useEditorDialogs();
  const { openFromEvent } = useEditorContextMenu();
  const { patch, setWorkspace } = useLayout();
  const { settings } = useEditorSettings();
  const heightOverrides = characterHeightOverridesFromSettings(settings);

  useEffect(() => subscribeMeshyUi(setUi), []);

  const job = ui.job;
  const hasModel = Boolean(job?.modelUrl) && job?.phase === 'succeeded';
  const canAutoRig = hasModel && job?.resource !== 'rigging' && Boolean(job?.taskId);
  const isRigged = hasModel && job?.resource === 'rigging';
  const isCharacter = ui.formValues?.asset_category === 'character'
    || job?.settings?.asset_category === 'character'
    || isRigged;
  const showHeightControls = hasModel && (isCharacter || canAutoRig);
  const characterAge = ui.characterAge || 'adult';
  /** Typed Height wins; otherwise Age + Settings eyes (the measuring mark). Same value rigs and imports. */
  const rigHeightMeters = resolveCharacterStatureMeters({
    userSet: ui.rigHeightUserSet,
    userMeters: ui.rigHeightMeters,
    ageId: characterAge,
    settings: heightOverrides,
  });
  const phaseLabel = describePhase(ui);

  useEffect(() => {
    if (!job?.taskId) return;
    let cancelled = false;
    (async () => {
      try {
        const listed = await fetchMeshyTextureMaps({ jobId: job.jobId, taskId: job.taskId });
        if (cancelled) return;
        setMapsNote(listed.note || (listed.embeddedInGlb
          ? 'Maps are embedded in the GLB (shown under the preview). Fetch extracts separate files for Content Browser import (free).'
          : ''));
      } catch (err) {
        if (!cancelled) setMapsNote(err.message || String(err));
      }
    })();
    return () => { cancelled = true; };
  }, [job?.taskId, job?.jobId]);

  // Hide stale fetch notes when there is no job (avoid sync setState in the effect above).
  const mapsNoteVisible = job?.taskId ? mapsNote : '';

  const onImport = useCallback(async () => {
    try {
      const name = await prompt('Asset name', {
        title: isRigged ? 'Import Rigged Character' : 'Import Meshy Model',
        initialValue: ui.reference?.title || (isRigged ? 'Rigged Character' : 'Meshy Model'),
      });
      if (!name) return;
      const dest = await pickAiAssetDestination({
        title: 'Import Meshy model',
        kindRoot: 'Project Content/Meshes',
        packageName: name,
        hasCompanions: true,
      });
      if (!dest) return;
      setStatus('Importing Meshy GLB + texture maps into Content Browser…');
      const result = await meshyImportModel({
        name,
        folder: dest.primaryFolder,
        textureFolder: dest.textureFolder,
      });
      await refreshRegistry?.();
      if (result?.asset?.id) {
        selectAsset?.(result.asset.id);
        patch?.({ contentFolder: 'Project Content/Meshes' });
      }
      const texCount = Array.isArray(result?.textures) ? result.textures.length : 0;
      const texFolder = result?.textureFolder || null;
      if (texCount > 0 && texFolder) {
        patch?.({ contentFolder: texFolder });
        setStatus(`Imported mesh + ${texCount} map(s) → ${texFolder}`);
        notify?.(
          `Imported “${result?.asset?.name || name}” and ${texCount} texture map(s) into ${texFolder}`,
          { dialog: false },
        );
      } else {
        setStatus(`Imported mesh ${result?.asset?.id || ''}${result?.mapsNote ? ` — ${result.mapsNote}` : ''}`);
        notify?.(
          `Imported “${result?.asset?.name || name}”${result?.mapsNote ? ` (${result.mapsNote})` : ''}`,
          { dialog: false },
        );
      }
      return result;
    } catch (err) {
      notify(err.message || String(err), { dialog: true });
      return null;
    }
  }, [ui.reference, prompt, setStatus, refreshRegistry, selectAsset, patch, notify, isRigged]);

  const onAutoRig = useCallback(async () => {
    try {
      const credits = meshyLocalRigCredits();
      const summary = meshySummarizeRigSettings();
      const ok = await confirm(
        `Spend approximately ${credits} Meshy credits on Auto-rig?\n\n`
        + `${summary}\n`
        + '\nRequires a humanoid mesh with clear limbs. This will not auto-retry if it fails.',
        {
          title: 'Approve Meshy Auto-rig',
          confirmLabel: 'Auto-rig',
          tone: 'warning',
        },
      );
      if (!ok) return;
      setStatus('Submitting Meshy Auto-rig…');
      await meshyAutoRig({ confirmSpend: true });
      setStatus('Meshy Auto-rig finished');
    } catch (err) {
      notify(err.message || String(err), { dialog: true });
    }
  }, [confirm, notify, setStatus]);

  const onCreateCharacter = useCallback(async () => {
    try {
      let assetId = job?.importedAssetId || ui.imported?.id;
      let assetName = job?.importedAssetName || ui.imported?.name || null;
      if (!assetId) {
        const result = await onImport();
        assetId = result?.asset?.id;
        assetName = result?.asset?.name || null;
      }
      if (!assetId) return;
      const name = await prompt('Character name', {
        title: 'Create Character',
        initialValue: assetName || ui.reference?.title || 'Character',
      });
      if (!name) return;
      const { createCharacterFromMesh } = await import('../characters/characterActions.js');
      const character = await createCharacterFromMesh({
        meshAssetId: assetId,
        name,
        heightMeters: job?.settings?.height_meters || rigHeightMeters,
        meshyRigTaskId: job?.resource === 'rigging' ? job.taskId : null,
      });
      await setWorkspace?.('characters');
      setStatus(`Created character “${character.name}”`);
      notify?.(`Created character “${character.name}”`, { dialog: false });
    } catch (err) {
      notify(err.message || String(err), { dialog: true });
    }
  }, [
    job, ui.imported, ui.reference, rigHeightMeters, onImport, prompt,
    setWorkspace, setStatus, notify,
  ]);

  const onImportMapsOnly = useCallback(async () => {
    if (!job?.jobId && !job?.taskId) return;
    try {
      setMapsBusy(true);
      setStatus('Importing Meshy texture maps into Content Browser…');
      const result = await importMeshyTextureMaps({
        jobId: job.jobId,
        taskId: job.taskId,
        assetBaseName: ui.reference?.title || job?.importedAssetId || 'Meshy',
      });
      await refreshRegistry?.();
      const texCount = Array.isArray(result?.textures) ? result.textures.length : 0;
      if (texCount > 0 && result.textureFolder) {
        patch?.({ contentFolder: result.textureFolder });
        if (result.textures[0]?.id) selectAsset?.(result.textures[0].id);
      }
      setMapsNote(result?.note || `Imported ${texCount} map(s)`);
      setStatus(result?.note || `Imported ${texCount} map(s)`);
      notify?.(result?.note || `Imported ${texCount} map(s)`, { dialog: false });
    } catch (err) {
      notify(err.message || String(err), { dialog: true });
    } finally {
      setMapsBusy(false);
    }
  }, [job, ui.reference, refreshRegistry, patch, selectAsset, setStatus, notify]);

  const onFetchMaps = useCallback(async () => {
    if (!job?.taskId) return;
    try {
      setMapsBusy(true);
      setStatus('Fetching Meshy texture maps (no generation spend)…');
      const listed = await requestMeshyTextureMapDownload({
        jobId: job.jobId,
        taskId: job.taskId,
      });
      setMapsNote(`Fetched ${(listed.maps || []).length} map(s) for Content Browser import`);
      setStatus('Meshy texture maps ready');
    } catch (err) {
      notify(err.message || String(err));
    } finally {
      setMapsBusy(false);
    }
  }, [job?.jobId, job?.taskId, notify, setStatus]);

  const onDiscard = useCallback(async () => {
    await meshyDiscardResult();
    setStatus('Meshy result discarded (imported assets kept)');
  }, [setStatus]);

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
            ? `Meshy task ${job.taskId} · ${job.creditsConsumed ?? job.creditsEstimated} credits`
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
    <div className="bb-meshy-results" {...tutorialProps('meshy.results')}>
      <div className="bb-meshy-results__toolbar">
        <span className="bb-field-caption">Status</span>
        <span className={`bb-meshy-results__phase${ui.phase === 'failed' ? ' is-bad' : ''}`}>
          {phaseLabel}
        </span>
        {job?.progress != null && job.phase === 'running' && (
          <span className="bb-muted">
            {Math.round(job.progress)}
            %
          </span>
        )}
      </div>

      <div
        className="bb-meshy-results__stage"
        onContextMenu={openResultsMenu}
      >
        {hasModel ? (
          <MeshyModelPreview
            url={job.modelUrl}
            referenceUrl={ui.reference?.previewUrl || null}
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
            fitStandingHeightMeters={isCharacter
              ? (rigHeightMeters || MESHY_RIG_DEFAULT_HEIGHT_METERS)
              : null}
            showMaterialMaps={false}
            onMaterialMaps={setMaterialMaps}
          />
        ) : (
          <div className="bb-muted bb-meshy-results__empty">
            {ui.phase === 'running' || ui.phase === 'submitting'
              ? 'Generating 3D model…'
              : 'Generate an Image-to-3D result to preview the GLB here.'}
          </div>
        )}
      </div>

      <div className="bb-meshy-results__bar">
        <button
          type="button"
          className="bb-btn bb-btn--primary"
          disabled={!hasModel || ui.busy}
          onClick={onImport}
          {...helpProps('meshy.import')}
        >
          Import Model
        </button>
        {showHeightControls && (
          <>
            {isCharacter && (
              <label className="bb-field bb-meshy-results__rig-height" {...helpProps('meshy.autoRig.height')}>
                <span className="bb-field-caption">Age</span>
                <select
                  className="bb-select"
                  disabled={ui.busy}
                  value={ui.characterAge || 'adult'}
                  onChange={(e) => meshySetCharacterAge(e.target.value, heightOverrides)}
                >
                  {CHARACTER_HEIGHT_PRESETS.map((p) => (
                    <option key={p.id} value={p.id}>{p.label}</option>
                  ))}
                </select>
              </label>
            )}
            <label className="bb-field bb-meshy-results__rig-height" {...helpProps('meshy.autoRig.height')}>
              <span className="bb-field-caption">Height (m)</span>
              <ScrubNumberInput
                className="bb-input"
                min={0.1}
                max={10}
                step={0.05}
                disabled={ui.busy}
                value={rigHeightMeters || MESHY_RIG_DEFAULT_HEIGHT_METERS}
                onChange={(v) => meshySetRigHeight(v)}
              />
            </label>
          </>
        )}
        {canAutoRig && (
          <button
            type="button"
            className="bb-btn"
            disabled={ui.busy}
            onClick={() => { void onAutoRig(); }}
            {...helpProps('meshy.autoRig')}
          >
            Auto-rig…
          </button>
        )}
        {isRigged && (
          <button
            type="button"
            className="bb-btn"
            disabled={ui.busy}
            onClick={() => { void onCreateCharacter(); }}
            {...helpProps('meshy.createCharacter')}
          >
            Create Character
          </button>
        )}
        <button
          type="button"
          className="bb-btn bb-btn--ghost"
          disabled={!job}
          onClick={onDiscard}
          {...helpProps('meshy.discard')}
        >
          Discard
        </button>
        {job?.taskId && (
          <span className="bb-muted" title="Meshy task ID">
            {job.resource === 'rigging' ? 'Rig' : 'Task'}
            {' '}
            {job.taskId.slice(0, 8)}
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

      {hasModel && (
        <PreviewMaterialMapsStrip
          maps={materialMaps}
          collapsible
          defaultOpen={false}
          summary="Material maps"
        />
      )}

      {hasModel && (
        <details className="bb-meshy-results__maps" {...helpProps('meshy.importMaps')}>
          <summary>Import textures</summary>
          <p className="bb-muted">
            Mesh maps are listed above. Fetch extracts separate PBR files (free), then Import writes them into Textures.
          </p>
          <div className="bb-meshy-results__map-actions">
            <button
              type="button"
              className="bb-btn"
              disabled={mapsBusy || !job?.taskId}
              onClick={() => { void onFetchMaps(); }}
            >
              {mapsBusy ? 'Working…' : 'Fetch PBR maps'}
            </button>
            <button
              type="button"
              className="bb-btn"
              disabled={mapsBusy || !job?.taskId}
              onClick={() => { void onImportMapsOnly(); }}
              {...helpProps('meshy.importMaps')}
            >
              {mapsBusy ? 'Importing…' : 'Import textures'}
            </button>
          </div>
          {mapsNoteVisible && <p className="bb-muted">{mapsNoteVisible}</p>}
        </details>
      )}

      <MeshyStagingBrowser notify={notify} />

      {(job?.settings || job?.provenance) && (
        <details className="bb-meshy-results__meta">
          <summary>Generation details</summary>
          <dl className="bb-openart-meta">
            {job.taskId && (
              <>
                <dt>Task ID</dt>
                <dd>{job.taskId}</dd>
              </>
            )}
            {job.settings?.ai_model && (
              <>
                <dt>Geometry</dt>
                <dd>{job.settings.ai_model}</dd>
              </>
            )}
            {job.settings?.texture_model && (
              <>
                <dt>Texture</dt>
                <dd>
                  {job.settings.texture_model}
                  {' '}
                  @
                  {job.settings.texture_resolution}
                  {job.settings.enable_pbr ? ' · PBR' : ''}
                </dd>
              </>
            )}
            {job.creditsEstimated != null && (
              <>
                <dt>Credits (est.)</dt>
                <dd>{job.creditsEstimated}</dd>
              </>
            )}
            {job.creditsConsumed != null && (
              <>
                <dt>Credits (actual)</dt>
                <dd>{job.creditsConsumed}</dd>
              </>
            )}
            {job.provenance?.projectArtItemId && (
              <>
                <dt>Source art</dt>
                <dd>{job.provenance.projectArtItemId}</dd>
              </>
            )}
            {job.provenance?.region && (
              <>
                <dt>Region</dt>
                <dd>
                  {JSON.stringify(job.provenance.region)}
                </dd>
              </>
            )}
          </dl>
        </details>
      )}
    </div>
  );
}

function describePhase(ui) {
  switch (ui.phase) {
    case 'connecting': return 'Connecting…';
    case 'ready': return 'Ready';
    case 'estimating': return 'Estimating…';
    case 'awaiting_approval': return 'Awaiting approval';
    case 'submitting': return 'Submitting…';
    case 'running': return `Running${ui.job?.progress != null ? ` (${Math.round(ui.job.progress)}%)` : ''}`;
    case 'succeeded': return 'Succeeded';
    case 'failed': return ui.error || 'Failed';
    default: return 'Idle';
  }
}
