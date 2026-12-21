import { useEffect, useState, useSyncExternalStore } from 'react';
import { useAssetBrowser } from '../assets/AssetBrowserContext.jsx';
import { useEditorDialogs } from '../../ui/dialogs/EditorDialogContext.jsx';
import { MeshyModelPreview } from '../meshy/MeshyModelPreview.jsx';
import { PREVIEW_VIEWPORT_STORAGE } from '../preview/previewMultiViewport.js';
import { pickAiAssetDestination } from '../aiAssets/aiAssetDestinationPrompt.js';
import { TRIPO_MCP_RIG_SPECS } from '../../providers/tripoMcp/tripoMcpModels.js';
import { helpProps } from '../../ui/hoverHelp/helpProps.js';
import {
  getMeasuringRigState,
  subscribeMeasuringRig,
} from '../layout/measuringRigStore.js';
import { resolveTripoCharacterYawRadians } from '../../providers/tripo/tripoModels.js';
import {
  getTripoMcpUiState,
  subscribeTripoMcpUi,
  tripoMcpAutoRig,
  tripoMcpImportMesh,
  tripoMcpJobPreviewUrl,
  tripoMcpRefreshStagingNormalize,
  tripoMcpSetFormValue,
} from './tripoMcpUiStore.js';
import { tripoMcpStagingFileUrl } from '../../io/tripoMcpClient.js';
import {
  appliedPreviewSky,
  getPreviewSkyPrefs,
  setPreviewSkyPrefs,
  subscribePreviewSkyPrefs,
} from '../materials/previewSkyPrefs.js';

/**
 * Tripo Studio MCP result preview + import + Auto-rig.
 */
export function TripoMcpResults() {
  const [ui, setUi] = useState(() => getTripoMcpUiState());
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
  const { notify, refreshAssets } = useAssetBrowser();
  const { confirm } = useEditorDialogs();

  useEffect(() => subscribeTripoMcpUi(setUi), []);

  // Re-bake Adult height / Meshy +Z facing whenever Results mounts a character GLB.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        await tripoMcpRefreshStagingNormalize();
      } catch {
        /* keep current preview */
      }
      if (cancelled) return;
    })();
    return () => { cancelled = true; };
  }, []);

  const job = ui.job;
  const isCharacter = ui.formValues?.asset_category === 'character'
    || job?.form?.asset_category === 'character'
    || job?.mode === 'rig'
    || job?.mode === 'retarget';
  const charHeight = Number(
    ui.formValues?.character_height_meters
      ?? job?.form?.character_height_meters,
  );
  const fitStandingHeightMeters = isCharacter
    && Number.isFinite(charHeight)
    && charHeight > 0.1
    ? charHeight
    : null;
  const glbUrl = job?.relativePath
    ? tripoMcpStagingFileUrl(job.relativePath, {
      cacheBust: job.updatedAt || job.meshyFacingYawVersion || null,
    })
    : null;
  const previewYaw = !isCharacter
    ? 0
    : resolveTripoCharacterYawRadians({
      meshyFacingYaw: job?.meshyFacingYaw === true,
      meshyFacingYawVersion: job?.meshyFacingYawVersion,
    });
  const previewStill = tripoMcpJobPreviewUrl();
  const canRig = Boolean(job?.modelId && job?.phase === 'succeeded' && job?.relativePath);

  const onImport = async () => {
    try {
      const dest = await pickAiAssetDestination({
        title: 'Import Tripo Studio model',
        kindRoot: 'Project Content/Meshes',
        packageName: 'Tripo Studio Model',
        hasCompanions: false,
      });
      if (!dest) return;
      const result = await tripoMcpImportMesh({
        name: dest.packageName || 'Tripo Studio Model',
        folder: dest.primaryFolder || null,
      });
      await refreshAssets?.();
      notify(`Imported ${result.asset?.name || dest.packageName || 'mesh'}`);
    } catch (err) {
      notify(err.message);
    }
  };

  const onAutoRig = async () => {
    try {
      const first = await tripoMcpAutoRig({ confirmSpend: false });
      if (first?.needsConfirm) {
        const est = first.estimate;
        const cost = est?.credits == null
          ? 'an unpublished Studio list price'
          : `about ${est.credits} Studio credits`;
        const spec = ui.formValues?.rig_spec || 'mixamo';
        const ok = await confirm(
          `Spend ${cost} on Auto-rig?\n\n`
          + `Skeleton spec: ${spec}\n`
          + `${est?.note || ''}\n\n`
          + (spec !== 'mixamo'
            ? 'Spec is not Mixamo — Meshy Animation clips may not bind by name.\n'
            : ''),
          {
            title: 'Approve Tripo Studio Auto-rig',
            confirmLabel: 'Auto-rig',
          },
        );
        if (!ok) return;
        await tripoMcpAutoRig({ confirmSpend: true });
      }
      notify('Tripo Studio Auto-rig finished');
    } catch (err) {
      notify(err.message);
    }
  };

  if (!job && !ui.busy) {
    return (
      <div className="bb-muted bb-ai-assets__empty-results">
        {ui.connected
          ? 'Pick a Mode, Estimate, then Generate — the mesh appears here.'
          : 'Log in to Tripo Studio MCP, then Estimate and Generate to see a result here.'}
        {' '}
        Spends Studio subscription credits (Membership page for balance — not shown here; separate from CLI Tripo API credits).
      </div>
    );
  }

  const running = job
    && (job.phase === 'submitting' || job.phase === 'running' || job.phase === 'exporting');

  return (
    <div className="bb-meshy-results">
      <div className="bb-meshy-results__meta">
        <div>
          <strong>Status:</strong>
          {' '}
          {job?.phase || (ui.busy ? 'submitting' : '—')}
          {job?.progress != null ? ` · ${job.progress}%` : ''}
        </div>
        {job?.message && <div className="bb-muted">{job.message}</div>}
        {job?.mode && <div className="bb-muted">Mode {job.mode}</div>}
        {job?.taskId && <div className="bb-muted">Task {job.taskId}</div>}
        {job?.modelId && <div className="bb-muted">Model {job.modelId}</div>}
        {job?.error && <div className="bb-error">{job.error}</div>}
      </div>
      {job?.progress != null && running ? (
        <div
          className="bb-meshy-results__progress"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(job.progress)}
          aria-label="Tripo Studio generation progress"
        >
          <div className="bb-meshy-results__progress-bar">
            <div
              className="bb-meshy-results__progress-fill"
              style={{ width: `${Math.max(0, Math.min(100, Math.round(job.progress)))}%` }}
            />
          </div>
        </div>
      ) : null}

      {glbUrl && job?.phase === 'succeeded' && job.resultKind !== 'image' ? (
        <MeshyModelPreview
          url={glbUrl}
          modelYawRadians={previewYaw}
          showChrome={false}
          enableRigOverlay
          rigChrome={false}
          multiViewportStorageKey={PREVIEW_VIEWPORT_STORAGE.tripoStudio}
          previewChips="meshy"
          enableSkyBox
          sky={appliedPreviewSky(skyPrefs)}
          onSkyChange={(sky) => setPreviewSkyPrefs({ sky })}
          skyRotation={skyPrefs.skyRotation}
          onSkyRotationChange={(skyRotation) => setPreviewSkyPrefs({ skyRotation })}
          showRig={measuringRig.showRig}
          classicOrbit={measuringRig.classicOrbit}
          enableScaleMarks
          scaleMarksChrome={false}
          showScaleMarks={measuringRig.show}
          fitStandingHeightMeters={fitStandingHeightMeters}
        />
      ) : previewStill && job?.resultKind !== 'image' ? (
        <img className="bb-meshy-results__still" src={previewStill} alt="" />
      ) : job?.resultKind === 'image' && job?.phase === 'succeeded' ? (
        <div className="bb-muted">
          Multiview / image task finished. Switch Mode to Multiview to 3D and use the generated views, or list assets in Studio.
        </div>
      ) : running || ui.busy ? (
        <div className="bb-muted">
          {job?.message || 'Tripo Studio is working — mesh preview appears when export finishes.'}
          {job?.progress != null ? ` (${job.progress}%)` : ''}
          {' '}
          This often takes a few minutes.
        </div>
      ) : (
        <div className="bb-muted">Waiting for mesh…</div>
      )}

      {job?.phase === 'succeeded' && job?.relativePath && (
        <div className="bb-meshy-results__actions">
          {canRig && (
            <>
              <label className="bb-field" {...helpProps('tripo.autoRig.spec')}>
                <span className="bb-field-caption">Skeleton spec</span>
                <select
                  className="bb-select"
                  value={ui.formValues?.rig_spec || 'mixamo'}
                  disabled={ui.busy}
                  onChange={(e) => tripoMcpSetFormValue('rig_spec', e.target.value)}
                >
                  {TRIPO_MCP_RIG_SPECS.map((s) => (
                    <option key={s.id} value={s.id}>{s.label}</option>
                  ))}
                </select>
              </label>
              <button
                type="button"
                className="bb-btn"
                disabled={ui.busy}
                onClick={onAutoRig}
                {...helpProps('tripo.autoRig')}
              >
                Auto-rig…
              </button>
            </>
          )}
          <button type="button" className="bb-btn bb-btn--primary" disabled={ui.busy} onClick={onImport}>
            Import Model…
          </button>
        </div>
      )}
    </div>
  );
}
