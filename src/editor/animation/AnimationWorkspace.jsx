import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import {
  getMeasuringRigState,
  subscribeMeasuringRig,
} from '../layout/measuringRigStore.js';
import { useAssetBrowser } from '../assets/AssetBrowserContext.jsx';
import { PreviewSkyOverlay } from '../materials/PreviewSkyOverlay.jsx';
import {
  appliedPreviewSky,
  getPreviewSkyPrefs,
  setPreviewSkyPrefs,
  subscribePreviewSkyPrefs,
} from '../materials/previewSkyPrefs.js';
import { useEditorDialogs } from '../../ui/dialogs/EditorDialogContext.jsx';
import { useEditorContextMenu } from '../../ui/contextMenu/EditorContextMenu.jsx';
import { tutorialProps } from '../../ui/hoverHelp/helpProps.js';
import { ASSET_KINDS, listByKind } from '../../assets/AssetRegistry.js';
import { listCharacters } from '../../io/charactersClient.js';
import {
  createAnimation,
  deleteAnimation,
  getAnimation,
  listAnimations,
  setAnimationLibrary,
  updateAnimation,
} from '../../io/animationsClient.js';
import { LibraryCategoryList } from '../library/LibraryCategoryList.jsx';
import {
  approveMeshyTextToMotion,
  createMeshyTextToMotionEstimate,
  fetchMeshyJob,
  pollMeshyJob,
  recoverMeshyJobs,
  summarizeMeshyTextToMotion,
} from '../../io/meshyClient.js';
import { libraryClipPlayName } from '../../animation/animationClipSchema.js';
import { MeshyModelPreview } from '../meshy/MeshyModelPreview.jsx';
import { animationDocToThreeClip } from './clipThreeBridge.js';
import { extractClipFromGltf } from './extractClipFromGltf.js';
import { AnimationEditorPanel } from './AnimationEditorPanel.jsx';
import { AnimationInspectorPanel } from './AnimationInspectorPanel.jsx';
import {
  getAnimationUiState,
  setAnimationSelection,
  setAnimationTargetCharacter,
  subscribeAnimationUi,
} from './animationUiStore.js';

const SPLIT_MIN = 30;
const SPLIT_MAX = 85;
const SPLIT_STORAGE_KEY = 'bloodbound.animation.editorSplit.v1';

function loadEditorSplitPct() {
  try {
    const raw = sessionStorage.getItem(SPLIT_STORAGE_KEY);
    const n = Number(raw);
    if (Number.isFinite(n) && n >= SPLIT_MIN && n <= SPLIT_MAX) return n;
  } catch { /* ignore */ }
  return 62;
}

/**
 * Animation workspace — clip library + Text-to-Motion + bottom editor transport.
 * Target character supplies mesh + Meshy rig for preview and retarget.
 */
export function AnimationWorkspace() {
  const { registry, refreshRegistry } = useAssetBrowser();
  const { prompt, confirm, alert } = useEditorDialogs();
  const { openFromEvent } = useEditorContextMenu();
  const [animIndex, setAnimIndex] = useState({ animations: [] });
  const [charIndex, setCharIndex] = useState({ characters: [] });
  const ui = useSyncExternalStore(
    subscribeAnimationUi,
    getAnimationUiState,
    getAnimationUiState,
  );
  const measuringRig = useSyncExternalStore(
    subscribeMeasuringRig,
    getMeasuringRigState,
    getMeasuringRigState,
  );
  const selectedId = ui.selectedId;
  const targetCharacterId = ui.targetCharacterId;

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [docState, setDocState] = useState({ key: null, doc: null });

  const [motionPrompt, setMotionPrompt] = useState('a character running forward');
  const [motionMode, setMotionMode] = useState('swift');
  const [motionDuration, setMotionDuration] = useState(3);
  const [motionStatus, setMotionStatus] = useState(null);
  const [motionBusy, setMotionBusy] = useState(false);
  const [motionPreviewState, setMotionPreviewState] = useState({ key: null, url: null });
  const [lastMotionJobId, setLastMotionJobId] = useState(null);
  const [disableRootMotion, setDisableRootMotion] = useState(true);
  const [playLibrary, setPlayLibrary] = useState(true);
  const skyPrefs = useSyncExternalStore(
    subscribePreviewSkyPrefs,
    getPreviewSkyPrefs,
    getPreviewSkyPrefs,
  );
  const [previewUi, setPreviewUi] = useState({
    viewMode: 'textured',
    light: 1,
  });
  // Applied sky is None while the Sky checkbox is off. The last pick stays in prefs.
  const previewSkyUi = {
    ...previewUi,
    sky: appliedPreviewSky(skyPrefs),
    skyRotation: skyPrefs.skyRotation,
  };
  const setPreviewSky = (sky) => setPreviewSkyPrefs({ sky });
  const setPreviewSkyRotation = (skyRotation) => setPreviewSkyPrefs({ skyRotation });
  const [previewStats, setPreviewStats] = useState(null);
  const [focusNonce, setFocusNonce] = useState(0);
  const rootRef = useRef(null);
  const [topPct, setTopPct] = useState(loadEditorSplitPct);
  const [playbackPlaying, setPlaybackPlaying] = useState(false);
  const [playbackLoop, setPlaybackLoop] = useState(true);
  const [playhead, setPlayhead] = useState(0);
  const [playbackDuration, setPlaybackDuration] = useState(0);
  const [playbackSeek, setPlaybackSeek] = useState(null);
  const seekNonceRef = useRef(0);

  const refreshAnims = useCallback(async () => {
    try {
      const result = await listAnimations();
      setAnimIndex(result.index || { animations: [] });
      setError(null);
    } catch (err) {
      setError(err.message || String(err));
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [anims, chars] = await Promise.all([listAnimations(), listCharacters()]);
        if (cancelled) return;
        setAnimIndex(anims.index || { animations: [] });
        setCharIndex(chars.index || { characters: [] });
        setError(null);
      } catch (err) {
        if (!cancelled) setError(err.message || String(err));
      }
      if (!cancelled) void refreshRegistry?.();
    })();
    return () => { cancelled = true; };
  }, [refreshRegistry]);

  // Default to first character; keep last pick (localStorage) when it still exists.
  useEffect(() => {
    const list = charIndex.characters || [];
    if (!list.length) return;
    if (targetCharacterId && list.some((c) => c.id === targetCharacterId)) return;
    setAnimationTargetCharacter(list[0].id);
  }, [charIndex.characters, targetCharacterId]);

  useEffect(() => {
    if (!selectedId) return undefined;
    let cancelled = false;
    (async () => {
      try {
        const result = await getAnimation(selectedId);
        if (!cancelled) setDocState({ key: selectedId, doc: result.animation || null });
      } catch (err) {
        if (!cancelled) {
          setDocState({ key: selectedId, doc: null });
          setError(err.message || String(err));
        }
      }
    })();
    return () => { cancelled = true; };
  }, [selectedId, animIndex.animations]);

  const meshes = useMemo(
    () => listByKind(registry, ASSET_KINDS.mesh),
    [registry],
  );

  const targetCharacter = useMemo(
    () => (charIndex.characters || []).find((c) => c.id === targetCharacterId) || null,
    [charIndex.characters, targetCharacterId],
  );

  // Preview mesh follows the target character only — never the selected clip fetch,
  // so flipping library items cannot remount WebGL via a transient null mesh id.
  const meshAsset = useMemo(() => {
    const meshId = targetCharacter?.meshAssetId;
    if (!meshId) return null;
    return meshes.find((m) => m.id === meshId) || null;
  }, [targetCharacter, meshes]);

  const meshPreviewUrl = meshAsset?.path ? `/assets/${meshAsset.path}` : null;
  const motionPreviewUrl = motionPreviewState.key === targetCharacterId
    ? motionPreviewState.url
    : null;

  const [libraryDocs, setLibraryDocs] = useState([]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const summaries = animIndex.animations || [];
      const docs = [];
      for (const summary of summaries) {
        try {
          const got = await getAnimation(summary.id);
          if (got.animation) docs.push(got.animation);
        } catch {
          /* skip */
        }
      }
      if (!cancelled) setLibraryDocs(docs);
    })();
    return () => { cancelled = true; };
  }, [animIndex.animations]);

  const extraClips = useMemo(
    () => libraryDocs.map((doc) => animationDocToThreeClip(doc)).filter(Boolean),
    [libraryDocs],
  );

  // Prefer in-memory library docs so selection does not blank the clip while refetching.
  const selectedDoc = useMemo(() => {
    if (!selectedId) return null;
    if (docState.key === selectedId && docState.doc) return docState.doc;
    return libraryDocs.find((d) => d.id === selectedId) || null;
  }, [selectedId, docState, libraryDocs]);

  // Play by selectedId immediately (extraClips already registered as Library/<id>).
  const playingLibraryClip = playLibrary && selectedId
    ? libraryClipPlayName(selectedId)
    : null;
  const previewUrl = motionPreviewUrl && !playingLibraryClip
    ? motionPreviewUrl
    : meshPreviewUrl;
  const playClipName = motionPreviewUrl && !playingLibraryClip
    ? 'retarget_clip'
    : playingLibraryClip;

  const applyMotionJobPreview = useCallback((job) => {
    const url = job?.modelUrl
      || (job?.stagingGlbPath
        ? `/api/meshy?action=staging-file&path=${encodeURIComponent(job.stagingGlbPath)}`
        : null);
    if (!url || !targetCharacterId) return false;
    setMotionPreviewState({ key: targetCharacterId, url });
    setPlayLibrary(false);
    setMotionStatus('Ready — playing retarget_clip. Add to library if you like it.');
    return true;
  }, [targetCharacterId]);

  const onGenerateMotion = async () => {
    if (!targetCharacter?.meshyRigTaskId) {
      await alert('Select a character with a Meshy rig task (Auto-rig → Create Character).');
      return;
    }
    const settings = {
      prompt: motionPrompt,
      mode: motionMode,
      duration: motionDuration,
      rig_task_id: targetCharacter.meshyRigTaskId,
    };
    setMotionBusy(true);
    setMotionStatus('Estimating credits…');
    try {
      const estimate = await createMeshyTextToMotionEstimate({ settings });
      const summaryPayload = await summarizeMeshyTextToMotion(settings).catch(() => null);
      const summary = summaryPayload?.summary || [
        `Prompt: ${settings.prompt}`,
        `Mode: ${settings.mode}`,
        `Duration: ${settings.duration}s`,
        `Credits: ~${estimate.credits}`,
      ].join('\n');
      const ok = await confirm(
        `Spend approximately ${estimate.credits} Meshy credits?\n\n`
        + `${summary}\n`
        + '\nRuns Text-to-Motion, then retargets onto the selected character.',
        {
          title: 'Approve Meshy Text-to-Motion',
          confirmLabel: 'Generate',
          tone: 'warning',
        },
      );
      if (!ok) {
        setMotionStatus(null);
        return;
      }
      setMotionStatus('Submitting Text-to-Motion…');
      const started = await approveMeshyTextToMotion({
        estimateId: estimate.estimateId,
        confirmSpend: true,
      });
      let jobId = started.jobId;
      setLastMotionJobId(jobId);
      setMotionStatus('Generating motion…');
      let applied = false;
      for (let i = 0; i < 180; i += 1) {
        const polled = await pollMeshyJob(jobId);
        const job = polled.job;
        jobId = job.jobId || jobId;
        if (job.phase === 'succeeded') {
          applied = applyMotionJobPreview(job);
          if (!applied) {
            throw new Error('Meshy reported success but no staged GLB URL was returned');
          }
          break;
        }
        if (job.phase === 'failed' || job.phase === 'ambiguous') {
          throw new Error(job.error || 'Meshy Text-to-Motion failed');
        }
        const label = job.phase?.startsWith('retarget')
          ? 'Retargeting onto character…'
          : 'Generating motion…';
        setMotionStatus(`${label} (${job.status || job.phase})`);
        const waitSec = Math.max(polled.retryAfterSec ?? 5, 1);
        await new Promise((r) => setTimeout(r, waitSec * 1000));
      }
      if (!applied) {
        throw new Error('Timed out waiting for Text-to-Motion. Use “Show last result” if the job already finished.');
      }
    } catch (err) {
      setMotionStatus(err.message || String(err));
      await alert(err.message || String(err));
    } finally {
      setMotionBusy(false);
    }
  };

  const onShowLastMotionResult = async () => {
    setMotionBusy(true);
    try {
      let jobId = lastMotionJobId;
      if (!jobId) {
        const recovered = await recoverMeshyJobs();
        const hit = (recovered.jobs || [])
          .filter((j) => String(j.jobId || '').startsWith('mttm_') && j.phase === 'succeeded')
          .at(-1);
        jobId = hit?.jobId || null;
      }
      if (!jobId) {
        throw new Error('No finished Text-to-Motion job found. Generate one first.');
      }
      setLastMotionJobId(jobId);
      const result = await fetchMeshyJob(jobId);
      const job = result.job || result;
      if (job.phase !== 'succeeded') {
        throw new Error(`Job is ${job.phase || job.status || 'unknown'} — not ready yet`);
      }
      if (!applyMotionJobPreview(job)) {
        throw new Error('Job succeeded but has no model URL');
      }
    } catch (err) {
      setMotionStatus(err.message || String(err));
      await alert(err.message || String(err));
    } finally {
      setMotionBusy(false);
    }
  };

  const onAddMotionToLibrary = async () => {
    if (!targetCharacter || !motionPreviewUrl) {
      await alert('Generate or show a Text-to-Motion preview first.');
      return;
    }
    const suggested = (motionPrompt || 'Motion').trim().slice(0, 48) || 'Motion';
    const name = await prompt('Animation name', {
      title: 'Add to Animation library',
      initialValue: suggested,
    });
    if (name == null || !String(name).trim()) return;
    setMotionBusy(true);
    setMotionStatus('Extracting clip (no mesh)…');
    try {
      const extracted = await extractClipFromGltf(motionPreviewUrl, {
        clipName: 'retarget_clip',
      });
      if (!extracted?.tracks?.length) {
        throw new Error('No animation tracks found in the preview GLB');
      }
      const result = await createAnimation({
        name: String(name).trim(),
        duration: extracted.duration,
        tracks: extracted.tracks,
        characterId: targetCharacter.id,
        meshAssetId: targetCharacter.meshAssetId,
        source: {
          kind: 'meshy-text-to-motion',
          prompt: motionPrompt || null,
          sourceClipName: extracted.sourceClipName,
        },
      });
      const doc = result.animation;
      setAnimIndex(result.index || { animations: [] });
      setMotionPreviewState({ key: targetCharacterId, url: null });
      setAnimationSelection(doc.id);
      setPlayLibrary(true);
      setMotionStatus(`Saved “${doc.name}” to the library.`);
    } catch (err) {
      setMotionStatus(err.message || String(err));
      await alert(err.message || String(err));
    } finally {
      setMotionBusy(false);
    }
  };

  const onRename = async (item = null) => {
    const target = item || selectedDoc;
    if (!target?.id) return;
    if (item?.id && item.id !== selectedId) {
      setAnimationSelection(item.id);
      setPlayLibrary(true);
    }
    const name = await prompt('Animation name', {
      title: 'Rename Animation',
      initialValue: target.name,
    });
    if (name == null || !String(name).trim() || String(name).trim() === target.name) return;
    setBusy(true);
    try {
      const result = await updateAnimation({ id: target.id, name: String(name).trim() });
      setAnimIndex(result.index || { animations: [] });
      setDocState({ key: target.id, doc: result.animation || null });
    } catch (err) {
      await alert(err.message || String(err));
    } finally {
      setBusy(false);
    }
  };

  const resetTransport = useCallback((durationHint = 0) => {
    setPlaybackPlaying(false);
    setPlayhead(0);
    if (Number.isFinite(durationHint) && durationHint > 0) {
      setPlaybackDuration(durationHint);
    }
    seekNonceRef.current += 1;
    setPlaybackSeek({ time: 0, nonce: seekNonceRef.current });
  }, []);

  const cloneSelectedClip = async (name) => {
    const source = selectedDoc;
    if (!source?.id || !Array.isArray(source.tracks) || !source.tracks.length) {
      await alert('Select a library clip with tracks to copy.');
      return null;
    }
    const trimmed = String(name || '').trim();
    if (!trimmed) return null;
    setBusy(true);
    try {
      const result = await createAnimation({
        name: trimmed,
        duration: source.duration,
        tracks: source.tracks,
        characterId: source.characterId || targetCharacter?.id || null,
        meshAssetId: source.meshAssetId || targetCharacter?.meshAssetId || null,
        source: {
          ...(source.source && typeof source.source === 'object' ? source.source : {}),
          kind: source.source?.kind || 'duplicate',
          prompt: source.source?.prompt || null,
          sourceClipName: source.source?.sourceClipName || source.name || null,
        },
      });
      const doc = result.animation;
      setAnimIndex(result.index || { animations: [] });
      setAnimationSelection(doc.id);
      setPlayLibrary(true);
      setDocState({ key: doc.id, doc });
      resetTransport(Number(doc.duration) || 0);
      return doc;
    } catch (err) {
      await alert(err.message || String(err));
      return null;
    } finally {
      setBusy(false);
    }
  };

  const onDuplicate = async () => {
    if (!selectedDoc?.name) return;
    await cloneSelectedClip(`${selectedDoc.name} copy`);
  };

  const onSaveAs = async () => {
    if (!selectedDoc?.id) return;
    const name = await prompt('Animation name', {
      title: 'Save as',
      initialValue: `${selectedDoc.name} copy`,
    });
    if (name == null || !String(name).trim()) return;
    await cloneSelectedClip(String(name).trim());
  };

  const onDelete = async (item = null) => {
    const target = item || selectedDoc;
    if (!target?.id) return;
    const ok = await confirm(`Delete animation “${target.name}”?`, {
      title: 'Delete Animation',
      confirmLabel: 'Delete',
      tone: 'danger',
    });
    if (!ok) return;
    setBusy(true);
    try {
      const result = await deleteAnimation(target.id);
      setAnimIndex(result.index || { animations: [] });
      if (selectedId === target.id) {
        setAnimationSelection(null);
        setDocState({ key: null, doc: null });
      }
    } catch (err) {
      await alert(err.message || String(err));
    } finally {
      setBusy(false);
    }
  };

  const openDetailMenu = (event) => {
    if (event.target.closest('button, a, input, textarea, select, label')) return;
    const items = [];
    if (selectedDoc) {
      items.push(
        {
          id: 'play',
          label: 'Play',
          onSelect: () => {
            setAnimationSelection(selectedDoc.id);
            setPlayLibrary(true);
            resetTransport(Number(selectedDoc.duration) || 0);
            setPlaybackPlaying(true);
            if (motionPreviewUrl) {
              setMotionPreviewState({ key: targetCharacterId, url: null });
            }
          },
        },
        { id: 'rename', label: 'Rename…', onSelect: () => { void onRename(); } },
        { id: 'duplicate', label: 'Duplicate', onSelect: () => { void onDuplicate(); } },
        { id: 'saveAs', label: 'Save as…', onSelect: () => { void onSaveAs(); } },
        { id: 'delete', label: 'Delete', onSelect: () => { void onDelete(); } },
      );
    }
    if (motionPreviewUrl) {
      if (items.length) items.push({ id: 'sep-preview', separator: true });
      items.push(
        {
          id: 'add',
          label: 'Add to library…',
          onSelect: () => { void onAddMotionToLibrary(); },
        },
        {
          id: 'clear',
          label: 'Clear preview',
          onSelect: () => {
            setMotionPreviewState({ key: targetCharacterId, url: null });
            setMotionStatus(null);
            setPlayLibrary(Boolean(selectedDoc));
          },
        },
      );
    }
    if (!items.length) {
      items.push({
        id: 'refresh',
        label: 'Refresh library',
        onSelect: () => { void refreshAnims(); },
      });
    }
    openFromEvent(event, items);
  };

  const onLibraryChange = async (library) => {
    try {
      const result = await setAnimationLibrary(library);
      setAnimIndex(result.index || { animations: [], library });
    } catch (err) {
      await alert(err.message || String(err));
    }
  };

  const onSelectClip = (id) => {
    setAnimationSelection(id);
    setPlayLibrary(true);
    const summary = (animIndex.animations || []).find((a) => a.id === id);
    resetTransport(Number(summary?.duration) || 0);
    if (motionPreviewUrl) {
      setMotionPreviewState({ key: targetCharacterId, url: null });
    }
    // Keep Target Character as the user picked it — do not follow the clip's characterId.
  };

  const onPlaybackTime = useCallback((time, duration) => {
    setPlayhead(time);
    if (Number.isFinite(duration) && duration > 0) setPlaybackDuration(duration);
  }, []);

  const seekTo = useCallback((time) => {
    const t = Math.max(0, Number(time) || 0);
    setPlayhead(t);
    seekNonceRef.current += 1;
    setPlaybackSeek({ time: t, nonce: seekNonceRef.current });
  }, []);

  const startSplit = (e) => {
    e.preventDefault();
    const root = rootRef.current;
    if (!root) return;
    const move = (ev) => {
      const rect = root.getBoundingClientRect();
      const pct = ((ev.clientY - rect.top) / rect.height) * 100;
      const next = Math.min(SPLIT_MAX, Math.max(SPLIT_MIN, pct));
      setTopPct(next);
      try { sessionStorage.setItem(SPLIT_STORAGE_KEY, String(next)); } catch { /* ignore */ }
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', () => window.removeEventListener('pointermove', move), { once: true });
  };

  const libraryControlled = Boolean(playingLibraryClip);

  return (
    <div
      className="bb-workspace bb-animation"
      ref={rootRef}
      {...tutorialProps('workspace.animation')}
    >
      <div className="bb-animation__top" style={{ flexBasis: `${topPct}%` }}>
        <LibraryCategoryList
          title="Library"
          items={animIndex.animations || []}
          selectedId={selectedId}
          onSelect={onSelectClip}
          library={animIndex.library}
          onLibraryChange={onLibraryChange}
          categoryPrefix="acat"
          emptyMessage="No clips yet. Pick a character, generate Text-to-Motion, then Add to library."
          helpLibrary="animation.library"
          helpCategory="animation.category"
          helpCollapseAll="animation.collapseAll"
          collapseStorageKey="animation.library"
          error={error}
          onRenameItem={(item) => onRename(item)}
          onDeleteItem={(item) => onDelete(item)}
          onRefresh={refreshAnims}
          selectLabel="Select"
          headerActions={(
            <button
              type="button"
              className="bb-btn bb-btn--ghost"
              disabled={busy}
              onClick={() => { void refreshAnims(); }}
            >
              Refresh
            </button>
          )}
          renderMeta={(a) => (
            <span className="bb-muted">
              {Number.isFinite(a.duration) ? `${a.duration.toFixed(1)}s` : ''}
            </span>
          )}
        />

        <section className="bb-animation__detail" onContextMenu={openDetailMenu}>
          {previewUrl ? (
            <div className="bb-animation__preview">
              <PreviewSkyOverlay
                sky={previewSkyUi.sky}
                onSkyChange={setPreviewSky}
                skyRotation={previewSkyUi.skyRotation}
                onSkyRotationChange={setPreviewSkyRotation}
              />
              <MeshyModelPreview
                url={previewUrl}
                showChrome={false}
                enableRigOverlay
                enableScaleMarks
                scaleMarksChrome={false}
                showScaleMarks={measuringRig.show}
                playClipName={playClipName}
                extraClips={extraClips}
                disableRootMotion={disableRootMotion}
                playbackControlled={libraryControlled}
                playbackPlaying={libraryControlled ? playbackPlaying : true}
                playbackLoop={libraryControlled ? playbackLoop : true}
                playbackSeek={libraryControlled ? playbackSeek : null}
                onPlaybackTime={libraryControlled ? onPlaybackTime : null}
                viewMode={measuringRig.showWireframe ? 'wireframe' : previewUi.viewMode}
                onViewModeChange={(viewMode) => setPreviewUi((s) => ({ ...s, viewMode }))}
                light={previewUi.light}
                onLightChange={(light) => setPreviewUi((s) => ({ ...s, light }))}
                sky={previewSkyUi.sky}
                onSkyChange={setPreviewSky}
                skyRotation={previewSkyUi.skyRotation}
                onSkyRotationChange={setPreviewSkyRotation}
                rigChrome={false}
                showRig={measuringRig.showRig}
                showWeights={measuringRig.showWeights}
                showGrid={measuringRig.showGrid}
                showGround
                focusNonce={focusNonce}
                onStats={setPreviewStats}
              />
            </div>
          ) : (
            <div className="bb-muted bb-animation__empty">
              Select a target character with a mesh to preview and generate clips.
            </div>
          )}
        </section>

        <AnimationInspectorPanel
          characters={charIndex.characters || []}
          targetCharacter={targetCharacter}
          targetCharacterId={targetCharacterId}
          onTargetCharacterChange={(id) => {
            setAnimationTargetCharacter(id);
            setMotionPreviewState({ key: null, url: null });
            setMotionStatus(null);
            setPreviewStats(null);
          }}
          selectedClip={selectedDoc}
          busy={busy}
          motionPrompt={motionPrompt}
          motionMode={motionMode}
          motionDuration={motionDuration}
          motionStatus={motionStatus}
          motionBusy={motionBusy}
          onMotionPrompt={setMotionPrompt}
          onMotionMode={setMotionMode}
          onMotionDuration={setMotionDuration}
          onGenerateMotion={onGenerateMotion}
          hasMotionPreview={Boolean(motionPreviewUrl)}
          hasLastMotionJob={Boolean(lastMotionJobId)}
          onShowLastMotionResult={onShowLastMotionResult}
          onAddMotionToLibrary={onAddMotionToLibrary}
          onClearMotionPreview={() => {
            setMotionPreviewState({ key: targetCharacterId, url: null });
            setMotionStatus(null);
            setPlayLibrary(Boolean(selectedDoc));
          }}
          disableRootMotion={disableRootMotion}
          onDisableRootMotion={setDisableRootMotion}
          onRenameClip={onRename}
          onDeleteClip={onDelete}
          previewUi={previewUi}
          onPreviewUiChange={(partial) => setPreviewUi((s) => ({ ...s, ...partial }))}
          previewStats={previewStats}
          onFocusPreview={() => setFocusNonce((n) => n + 1)}
        />
      </div>

      <div
        className="bb-animation__split"
        onPointerDown={startSplit}
        role="separator"
        aria-orientation="horizontal"
        aria-label="Resize animation editor"
      />

      <div className="bb-animation__bottom">
        <AnimationEditorPanel
          clip={selectedDoc}
          busy={busy || motionBusy}
          playing={playbackPlaying}
          loop={playbackLoop}
          playhead={playhead}
          duration={playbackDuration || selectedDoc?.duration || 0}
          onPlay={() => setPlaybackPlaying(true)}
          onPause={() => setPlaybackPlaying(false)}
          onStop={() => {
            setPlaybackPlaying(false);
            seekTo(0);
          }}
          onLoopChange={setPlaybackLoop}
          onSeek={seekTo}
          onStep={(delta) => {
            const dur = playbackDuration || selectedDoc?.duration || 0;
            const next = Math.max(0, Math.min(dur || 0, playhead + delta));
            setPlaybackPlaying(false);
            seekTo(next);
          }}
          onDuplicate={() => { void onDuplicate(); }}
          onSaveAs={() => { void onSaveAs(); }}
          onRename={() => { void onRename(); }}
        />
      </div>
    </div>
  );
}
