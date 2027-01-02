import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import {
  getMeasuringRigState,
  getPreviewIkProps,
  previewIkStoreHandlers,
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
import { useAssetReferences } from '../assets/useAssetReferences.js';
import { tutorialProps } from '../../ui/hoverHelp/helpProps.js';
import { ASSET_KINDS, listByKind } from '../../assets/AssetRegistry.js';
import { listCharacters, loadCharacterPrefab } from '../../io/charactersClient.js';
import { World } from '../../core/World.js';
import { Actor } from '../../core/Actor.js';
import { createComponentFromJSON } from '../../components/componentRegistry.js';
import { characterPrefabEditState } from '../../characters/characterPrefab.js';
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
import {
  editAnimationClipTracks,
  smoothLoopBlendWindowSec,
} from '../../animation/editAnimationClip.js';
import { recommendLoopPoints } from '../../animation/recommendLoopPoints.js';
import { MeshyModelPreview } from '../meshy/MeshyModelPreview.jsx';
import { WeaponClipPreview } from './WeaponClipPreview.jsx';
import { WeaponPreviewHierarchy } from './WeaponPreviewHierarchy.jsx';
import {
  findWeaponForClip,
  loadResolvedWeaponDefinition,
  loadResolvedWeaponDefinitions,
} from './weaponClipPreviewLookup.js';
import { useMotionShopClipAuthoring } from './useMotionShopClipAuthoring.js';
import { useDraftUndoHotkey } from '../useDraftUndoHotkey.js';
import { useDraftSaveHotkey } from '../useDraftSaveHotkey.js';
import { WEAPON_CLIP_ANIM_ROOT } from '../../animation/weaponClipKeys.js';
import { PREVIEW_VIEWPORT_STORAGE } from '../preview/previewMultiViewport.js';
import { animationDocToThreeClip } from './clipThreeBridge.js';
import { extractClipFromGltf } from './extractClipFromGltf.js';
import { AnimationEditorPanel } from './AnimationEditorPanel.jsx';
import { AnimationInspectorPanel } from './AnimationInspectorPanel.jsx';
import { meshyAutoRigForCharacter } from './meshyAutoRigForCharacter.js';
import { trackProjectWork } from '../persistence/projectWork.js';
import { SAVE_AS_LABEL } from '../saveAs.js';
import {
  getAnimationUiState,
  setAnimationSelection,
  setAnimationTargetCharacter,
  setAnimationTargetKind,
  setAnimationTargetWeapon,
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
 * Animation workspace — clip library + Text-to-Motion + center-column editor transport.
 * Target character supplies mesh + Meshy rig for preview and retarget.
 */
export function AnimationWorkspace() {
  const { registry, refreshRegistry, getPrefabDefinition, getParticleDefinition, assetResolver } = useAssetBrowser();
  const { prompt, confirm, alert } = useEditorDialogs();
  const { openFromEvent } = useEditorContextMenu();
  const { confirmDelete, referencesMenuItem } = useAssetReferences();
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
  const targetKind = ui.targetKind === 'weapon' ? 'weapon' : 'character';
  const targetWeaponId = ui.targetWeaponId;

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
  const focusNonce = 0;
  const rootRef = useRef(null);
  const centerRef = useRef(null);
  const [topPct, setTopPct] = useState(loadEditorSplitPct);
  const [playbackPlaying, setPlaybackPlaying] = useState(false);
  const [playbackLoop, setPlaybackLoop] = useState(true);
  const [playhead, setPlayhead] = useState(0);
  const [playbackDuration, setPlaybackDuration] = useState(0);
  const [playbackSeek, setPlaybackSeek] = useState(null);
  const [trimMarks, setTrimMarks] = useState({ id: null, in: null, out: null });
  const seekNonceRef = useRef(0);
  const poseApiRef = useRef(null);
  const onPoseApi = useCallback((api) => {
    poseApiRef.current = api;
  }, []);
  const [selectedPartId, setSelectedPartId] = useState(WEAPON_CLIP_ANIM_ROOT);
  const [weaponDefs, setWeaponDefs] = useState([]);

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
  const [loadedStagedWeapon, setLoadedStagedWeapon] = useState(null);

  useEffect(() => {
    let cancelled = false;
    void loadResolvedWeaponDefinitions(registry, getPrefabDefinition).then((defs) => {
      if (!cancelled) setWeaponDefs(defs);
    }).catch(() => {
      if (!cancelled) setWeaponDefs([]);
    });
    return () => { cancelled = true; };
  }, [registry, getPrefabDefinition]);

  useEffect(() => {
    if (!weaponDefs.length) return;
    if (targetWeaponId && weaponDefs.some((w) => w.id === targetWeaponId)) return;
    setAnimationTargetWeapon(weaponDefs[0].id);
  }, [weaponDefs, targetWeaponId]);

  useEffect(() => {
    let cancelled = false;
    if (!targetWeaponId) {
      return undefined;
    }
    void loadResolvedWeaponDefinition(targetWeaponId, registry, getPrefabDefinition).then((def) => {
      if (!cancelled) setLoadedStagedWeapon(def);
    }).catch(() => {
      if (!cancelled) setLoadedStagedWeapon(null);
    });
    return () => { cancelled = true; };
  }, [targetWeaponId, registry, getPrefabDefinition]);

  const stagedWeapon = targetKind === 'weapon' ? loadedStagedWeapon : null;
  const [characterPrefabPreview, setCharacterPrefabPreview] = useState({
    id: null,
    world: null,
    sockets: [],
    revision: 0,
  });
  const visibleCharacterPrefabPreview = characterPrefabPreview.id === targetCharacterId
    ? characterPrefabPreview
    : { world: null, sockets: [], revision: 0 };

  useEffect(() => {
    let cancelled = false;
    if (!targetCharacterId) return undefined;
    void loadCharacterPrefab(targetCharacterId).then((result) => {
      if (cancelled) return;
      const loaded = characterPrefabEditState(result.prefab, result.character?.name || 'Character');
      const world = new World({ name: loaded.level.name, schemaVersion: 2 });
      for (const json of loaded.level.actors || []) {
        world.addActor(Actor.fromJSON(json, createComponentFromJSON));
      }
      setCharacterPrefabPreview({
        id: targetCharacterId,
        world,
        sockets: loaded.sockets || [],
        revision: Date.now(),
      });
    }).catch(() => {
      if (!cancelled) {
        setCharacterPrefabPreview({
          id: targetCharacterId,
          world: null,
          sockets: [],
          revision: 0,
        });
      }
    });
    return () => { cancelled = true; };
  }, [targetCharacterId]);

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

  const resetTransport = useCallback((durationHint = 0) => {
    setPlayhead(0);
    if (Number.isFinite(durationHint) && durationHint > 0) {
      setPlaybackDuration(durationHint);
    }
    seekNonceRef.current += 1;
    setPlaybackSeek({ time: 0, nonce: seekNonceRef.current });
    setPlaybackPlaying(true);
  }, []);

  const seekTo = useCallback((time) => {
    const t = Math.max(0, Number(time) || 0);
    setPlayhead(t);
    seekNonceRef.current += 1;
    setPlaybackSeek({ time: t, nonce: seekNonceRef.current });
  }, []);

  const clipAuthoring = useMotionShopClipAuthoring({
    loadedDoc: selectedDoc,
    selectedPartId,
    poseApiRef,
    playhead,
    stagedWeapon,
    setPlaybackPlaying,
    setPlaybackDuration,
    seekTo,
    createAnimation,
    updateAnimation,
    setBusy,
    setError,
    alert,
    prompt,
    confirm,
    setAnimIndex,
    setDocState,
    setAnimationSelection,
    setPlayLibrary,
    resetTransport,
  });
  const clipDoc = clipAuthoring.clipDoc || selectedDoc;

  useDraftUndoHotkey({
    rootRef,
    undo: clipAuthoring.undo,
    redo: clipAuthoring.redo,
  });
  useDraftSaveHotkey({
    rootRef,
    dirty: clipAuthoring.dirty,
    saving: busy,
    save: clipAuthoring.saveClipDraft,
  });

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      if (!selectedId) return;
      try {
        const weapon = await findWeaponForClip(selectedId, registry, getPrefabDefinition);
        if (!cancelled && weapon?.id) {
          setAnimationTargetKind('weapon');
          setAnimationTargetWeapon(weapon.id);
          setSelectedPartId(WEAPON_CLIP_ANIM_ROOT);
        }
      } catch {
        /* keep the current Target */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [selectedId, registry, getPrefabDefinition]);

  const trimIn = trimMarks.id === selectedId ? trimMarks.in : null;
  const trimOut = trimMarks.id === selectedId ? trimMarks.out : null;
  const playbackRange = Number.isFinite(Number(trimIn))
    && Number.isFinite(Number(trimOut))
    && Number(trimOut) > Number(trimIn) + 1e-4
    ? { start: Number(trimIn), end: Number(trimOut) }
    : null;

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

  const refreshCharacters = useCallback(async () => {
    const chars = await listCharacters();
    setCharIndex(chars.index || { characters: [] });
    return chars;
  }, []);

  const onMeshyAutoRigTarget = async () => {
    if (!targetCharacter?.id) {
      await alert('Select a target character first.');
      return;
    }
    if (targetCharacter.meshyRigTaskId) {
      await alert('This character already has a Meshy rig task id for Text-to-Motion.');
      return;
    }
    if (!meshAsset?.path) {
      await alert('Target character has no mesh asset to Auto-rig.');
      return;
    }
    setMotionBusy(true);
    try {
      const result = await trackProjectWork('Meshy auto-rig', () => meshyAutoRigForCharacter({
        character: targetCharacter,
        meshAsset,
        confirm,
        onStatus: setMotionStatus,
      }));
      if (!result) return;
      await refreshCharacters();
      await refreshRegistry?.();
      setPreviewStats(null);
    } catch (err) {
      setMotionStatus(err.message || String(err));
      await alert(err.message || String(err));
    } finally {
      setMotionBusy(false);
    }
  };

  const onGenerateMotion = async () => {
    if (!targetCharacter?.meshyRigTaskId) {
      await alert(
        'This character has no Meshy rig task. Use Meshy Auto-rig… in Text to Motion '
        + '(or Auto-rig → Create Character in AI Assets).',
      );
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

  const cloneSelectedClip = async (name, { useTrimMarks = false } = {}) => {
    const source = clipDoc;
    if (!source?.id || !Array.isArray(source.tracks) || !source.tracks.length) {
      await alert('Select a library clip with tracks to copy.');
      return null;
    }
    const trimmed = String(name || '').trim();
    if (!trimmed) return null;

    let tracks = source.tracks;
    let duration = source.duration;
    let bakedRange = null;
    if (useTrimMarks && playbackRange) {
      const cropped = editAnimationClipTracks(
        source.tracks,
        source.duration,
        'trim',
        { start: playbackRange.start, end: playbackRange.end },
      );
      if (!cropped?.tracks?.length) {
        await alert('Could not bake the In–Out region into the new clip.');
        return null;
      }
      tracks = cropped.tracks;
      duration = cropped.duration;
      bakedRange = { start: playbackRange.start, end: playbackRange.end };
    }

    setBusy(true);
    try {
      const result = await createAnimation({
        name: trimmed,
        duration,
        tracks,
        ...clipAuthoring.clipCopyAssetIds(source),
        source: {
          ...(source.source && typeof source.source === 'object' ? source.source : {}),
          kind: bakedRange ? 'loopRegion' : (source.source?.kind || 'duplicate'),
          prompt: source.source?.prompt || null,
          sourceClipName: source.source?.sourceClipName || source.name || null,
          ...(bakedRange
            ? {
              loopIn: bakedRange.start,
              loopOut: bakedRange.end,
            }
            : {}),
        },
      });
      const doc = result.animation;
      setAnimIndex(result.index || { animations: [] });
      setAnimationSelection(doc.id);
      setPlayLibrary(true);
      setDocState({ key: doc.id, doc });
      // New clip is already cropped — marks from the source no longer apply.
      setTrimMarks({ id: null, in: null, out: null });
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
    if (playbackRange) {
      const ok = await confirm(
        `In and Out are set (${playbackRange.start.toFixed(2)}s – ${playbackRange.end.toFixed(2)}s).\n\n`
        + 'Duplicate that region as a new clip? (Keeps Match ends and other edits already saved.)\n\n'
        + 'Clear marks first if you want a full-clip duplicate.',
        {
          title: 'Duplicate loop region',
          confirmLabel: 'Duplicate region',
        },
      );
      if (!ok) return;
      await cloneSelectedClip(`${selectedDoc.name} copy`, { useTrimMarks: true });
      return;
    }
    await cloneSelectedClip(`${selectedDoc.name} copy`);
  };

  const onSaveAs = async () => {
    if (!selectedDoc?.id) return;
    const name = await prompt('Animation name', {
      title: 'Save Animation As',
      initialValue: `${selectedDoc.name} copy`,
    });
    if (name == null || !String(name).trim()) return;
    if (playbackRange) {
      const ok = await confirm(
        `In and Out are set (${playbackRange.start.toFixed(2)}s – ${playbackRange.end.toFixed(2)}s).\n\n`
        + `Save “${String(name).trim()}” as that region only? `
        + '(Keeps Match ends and other edits already saved on this clip.)\n\n'
        + 'Clear marks first if you want a full-clip copy.',
        {
          title: 'Save loop region',
          confirmLabel: 'Save region',
        },
      );
      if (!ok) return;
      await cloneSelectedClip(String(name).trim(), { useTrimMarks: true });
      return;
    }
    await cloneSelectedClip(String(name).trim());
  };

  const applySavedClipEdit = async (
    op,
    params = {},
    { confirmMessage = null, keepTrimMarks = false } = {},
  ) => {
    if (clipAuthoring.dirty) {
      await alert('Save the clip draft before applying a clip-level edit.');
      return null;
    }
    const source = selectedDoc;
    if (!source?.id || !Array.isArray(source.tracks) || !source.tracks.length) {
      await alert('Select a library clip with tracks to edit.');
      return null;
    }
    if (confirmMessage) {
      const ok = await confirm(confirmMessage, { title: 'Edit clip' });
      if (!ok) return null;
    }
    const edited = editAnimationClipTracks(
      source.tracks,
      source.duration,
      op,
      params,
    );
    if (!edited?.tracks?.length) {
      await alert(
        op === 'stripRoot'
          ? 'No root-position tracks to strip on this clip.'
          : 'Could not apply that edit to this clip.',
      );
      return null;
    }
    const preservedTrim = keepTrimMarks && selectedId
      ? { id: selectedId, in: trimIn, out: trimOut }
      : null;
    setBusy(true);
    try {
      const result = await updateAnimation({
        id: source.id,
        duration: edited.duration,
        tracks: edited.tracks,
      });
      const doc = result.animation;
      setAnimIndex(result.index || { animations: [] });
      setDocState({ key: doc.id, doc });
      if (preservedTrim && (preservedTrim.in != null || preservedTrim.out != null)) {
        setTrimMarks(preservedTrim);
      } else {
        setTrimMarks({ id: null, in: null, out: null });
      }
      setPlayLibrary(true);
      resetTransport(Number(doc.duration) || 0);
      if (preservedTrim?.in != null) {
        seekTo(preservedTrim.in);
      }
      return doc;
    } catch (err) {
      await alert(err.message || String(err));
      return null;
    } finally {
      setBusy(false);
    }
  };

  const onApplyTrim = async () => {
    const t0 = Number(trimIn);
    const t1 = Number(trimOut);
    if (!(Number.isFinite(t0) && Number.isFinite(t1) && t1 > t0 + 1e-4)) {
      await alert('Set In and Out marks first (Out must be after In).');
      return;
    }
    const ok = await confirm(
      `Trim “${selectedDoc?.name || 'clip'}” to ${t0.toFixed(2)}s – ${t1.toFixed(2)}s and overwrite the saved clip?`,
      { title: 'Okay', confirmLabel: 'Okay' },
    );
    if (!ok) return;
    await applySavedClipEdit('trim', { start: t0, end: t1 });
  };

  const onSpeed = async (requestedRate = null) => {
    if (!selectedDoc?.id) return;
    const speed = Number(requestedRate);
    if (!Number.isFinite(speed) || speed < 0.05 || speed > 20) {
      await alert('Speed must be between 0.05 and 20.');
      return;
    }
    if (Math.abs(speed - 1) < 1e-6) return;
    const ok = await confirm(
      `Bake speed ×${speed.toFixed(2)} into “${selectedDoc.name}” and overwrite the saved clip?\n\n`
      + 'This retimes the track keys (faster shortens the clip).',
      { title: 'Apply speed' },
    );
    if (!ok) return;
    await applySavedClipEdit('speed', { speed });
  };

  const onReverse = async () => {
    await applySavedClipEdit('reverse', {}, {
      confirmMessage: `Reverse “${selectedDoc?.name || 'clip'}” and overwrite the saved clip?`,
    });
  };

  const onStripRoot = async () => {
    await applySavedClipEdit('stripRoot', {}, {
      confirmMessage: `Bake strip-root-motion into “${selectedDoc?.name || 'clip'}” (locks Hips X/Z) and overwrite the saved clip?`,
    });
  };

  const onSmoothLoop = async (requestedWindowSec = null) => {
    if (!selectedDoc?.id) return;
    const hasMarks = playbackRange != null;
    const spanStart = hasMarks ? playbackRange.start : 0;
    const spanEnd = hasMarks
      ? playbackRange.end
      : (Number(selectedDoc.duration) || playbackDuration || 0);
    const span = Math.max(0, spanEnd - spanStart);
    if (!(span > 1e-3)) {
      await alert('Clip is too short to smooth a loop seam.');
      return;
    }
    const windowSec = smoothLoopBlendWindowSec(span, requestedWindowSec);
    if (!(windowSec > 1e-4)) {
      await alert('Blend window is too small for this clip.');
      return;
    }
    const where = hasMarks
      ? `In ${playbackRange.start.toFixed(2)}s ↔ Out ${playbackRange.end.toFixed(2)}s`
      : '0 ↔ end';
    const ok = await confirm(
      `Match Out → In on “${selectedDoc.name}” (${where}) `
      + `with a ${windowSec.toFixed(3)}s blend into Out and overwrite the saved clip?\n\n`
      + 'Keeps the In pose; morphs the last Blend seconds so Out matches In, '
      + 'and adds frames in that window for a stronger smooth morph. Root XZ is left alone.',
      { title: 'Match ends' },
    );
    if (!ok) return;
    await applySavedClipEdit(
      'smoothLoop',
      {
        ...(hasMarks
          ? { start: playbackRange.start, end: playbackRange.end }
          : {}),
        windowSec,
      },
      { keepTrimMarks: hasMarks },
    );
  };

  const onDelete = async (item = null) => {
    const target = item || selectedDoc;
    if (!target?.id) return;
    if (target.id === selectedId && !(await clipAuthoring.confirmDiscardClipDraft('Delete this clip'))) {
      return;
    }
    const ok = await confirmDelete([target.id], {
      message: `Delete animation “${target.name}”?`,
      title: 'Delete Animation',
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
        { id: 'saveAs', label: SAVE_AS_LABEL, onSelect: () => { void onSaveAs(); } },
        { id: 'delete', label: 'Delete', onSelect: () => { void onDelete(); } },
        referencesMenuItem(selectedDoc.id),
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
    void (async () => {
      if (id !== selectedId && !(await clipAuthoring.confirmDiscardClipDraft('Select another clip'))) {
        return;
      }
      setAnimationSelection(id);
      setPlayLibrary(true);
      const summary = (animIndex.animations || []).find((a) => a.id === id);
      resetTransport(Number(summary?.duration) || 0);
      if (motionPreviewUrl) {
        setMotionPreviewState({ key: targetCharacterId, url: null });
      }
      // Keep Target Character as the user picked it — do not follow the clip's characterId.
    })();
  };

  const onPlaybackTime = useCallback((time, duration) => {
    setPlayhead(time);
    if (Number.isFinite(duration) && duration > 0) setPlaybackDuration(duration);
  }, []);

  const startSplit = (e) => {
    e.preventDefault();
    const center = centerRef.current;
    if (!center) return;
    const move = (ev) => {
      const rect = center.getBoundingClientRect();
      if (!(rect.height > 0)) return;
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
      <LibraryCategoryList
        title="Library"
        items={animIndex.animations || []}
        selectedId={selectedId}
        onSelect={onSelectClip}
        library={animIndex.library}
        onLibraryChange={onLibraryChange}
        categoryPrefix="acat"
        emptyMessage="No clips yet. Pick a character for Text-to-Motion, or pick a Weapon and create a New clip."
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

      <div className="bb-animation__center" ref={centerRef}>
        <section
          className="bb-animation__detail"
          style={{ flexBasis: `${topPct}%` }}
          onContextMenu={openDetailMenu}
        >
          {targetKind === 'weapon' && stagedWeapon ? (
            <div className="bb-animation__preview">
              <WeaponPreviewHierarchy
                definition={stagedWeapon}
                selectedPartId={selectedPartId}
                onSelectPart={setSelectedPartId}
              />
              <WeaponClipPreview
                definition={stagedWeapon}
                clipDoc={clipDoc}
                assetResolver={assetResolver}
                playing={libraryControlled ? playbackPlaying : true}
                loop={libraryControlled ? playbackLoop : true}
                seek={libraryControlled ? playbackSeek : null}
                onPlaybackTime={libraryControlled ? onPlaybackTime : null}
                selectedPartId={selectedPartId}
                onSelectPart={setSelectedPartId}
                onPausePlayback={() => setPlaybackPlaying(false)}
                onPoseApi={onPoseApi}
              />
            </div>
          ) : targetKind === 'weapon' ? (
            <div className="bb-muted bb-animation__empty">
              Pick a Target weapon to preview and key its parts.
            </div>
          ) : previewUrl ? (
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
                multiViewportStorageKey={PREVIEW_VIEWPORT_STORAGE.animation}
                previewChips="animation"
                showScaleMarks={measuringRig.show}
                playClipName={playClipName}
                extraClips={extraClips}
                disableRootMotion={disableRootMotion}
                {...getPreviewIkProps(measuringRig)}
                playbackControlled={libraryControlled}
                playbackPlaying={libraryControlled ? playbackPlaying : true}
                playbackLoop={libraryControlled ? playbackLoop : true}
                playbackRange={libraryControlled ? playbackRange : null}
                playbackSeek={libraryControlled ? playbackSeek : null}
                onPlaybackTime={libraryControlled ? onPlaybackTime : null}
                onPlaybackPlayingChange={libraryControlled ? setPlaybackPlaying : null}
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
                classicOrbit={measuringRig.classicOrbit}
                showGround
                focusNonce={focusNonce}
                onStats={setPreviewStats}
                characterPrefabWorld={visibleCharacterPrefabPreview.world}
                characterPrefabSockets={visibleCharacterPrefabPreview.sockets}
                characterPrefabRevision={visibleCharacterPrefabPreview.revision}
                getMeshUrl={assetResolver?.getMeshUrl}
                getParticleDefinition={getParticleDefinition}
                resolveTextureUrl={assetResolver?.getTextureUrl}
              />
            </div>
          ) : (
            <div className="bb-muted bb-animation__empty">
              Select a target character with a mesh to preview and generate clips.
            </div>
          )}
        </section>

        <div
          className="bb-animation__split"
          onPointerDown={startSplit}
          role="separator"
          aria-orientation="horizontal"
          aria-label="Resize animation editor"
        />

        <div className="bb-animation__bottom">
          <AnimationEditorPanel
            clip={clipDoc}
            busy={busy || motionBusy}
            playing={playbackPlaying}
            loop={playbackLoop}
            playhead={playhead}
            duration={playbackDuration || clipDoc?.duration || 0}
            keyTimes={clipAuthoring.keyTimes}
            canEditKeys={targetKind === 'weapon' && Boolean(clipDoc?.id) && Boolean(selectedPartId)}
            hasKeyAtPlayhead={clipAuthoring.hasKeyAtPlayhead}
            onRecordKey={() => { void clipAuthoring.recordKey(); }}
            onDeleteKey={() => { void clipAuthoring.deleteKey(); }}
            onDurationChange={clipAuthoring.changeDuration}
            trimIn={trimIn}
            trimOut={trimOut}
            onPlay={() => {
              if (playbackRange) {
                if (playhead < playbackRange.start - 1e-4
                  || playhead >= playbackRange.end - 1e-3) {
                  seekTo(playbackRange.start);
                }
              }
              setPlaybackPlaying(true);
            }}
            onPause={() => setPlaybackPlaying(false)}
            onStop={() => {
              setPlaybackPlaying(false);
              seekTo(playbackRange ? playbackRange.start : 0);
            }}
            onLoopChange={setPlaybackLoop}
            onSeek={seekTo}
            onStep={(delta) => {
              const dur = playbackDuration || selectedDoc?.duration || 0;
              let next = playhead + delta;
              if (playbackRange) {
                next = Math.max(playbackRange.start, Math.min(playbackRange.end, next));
              } else {
                next = Math.max(0, Math.min(dur || 0, next));
              }
              setPlaybackPlaying(false);
              seekTo(next);
            }}
            onSetTrimIn={(t) => {
              setPlaybackPlaying(false);
              if (!selectedId) return;
              setTrimMarks((prev) => ({
                id: selectedId,
                in: Math.max(0, Number(t) || 0),
                out: prev.id === selectedId ? prev.out : null,
              }));
            }}
            onSetTrimOut={(t) => {
              setPlaybackPlaying(false);
              if (!selectedId) return;
              const dur = playbackDuration || selectedDoc?.duration || 0;
              const next = Math.max(0, Number(t) || 0);
              setTrimMarks((prev) => ({
                id: selectedId,
                in: prev.id === selectedId ? prev.in : null,
                out: dur > 0 ? Math.min(dur, next) : next,
              }));
            }}
            onClearTrim={() => {
              setTrimMarks({ id: null, in: null, out: null });
            }}
            onRecommendLoop={() => {
              if (!selectedId || !clipDoc?.tracks?.length) return;
              setPlaybackPlaying(false);
              const dur = playbackDuration || clipDoc.duration || 0;
              const seedIn = trimIn;
              const seedOut = trimOut;
              const rec = recommendLoopPoints(clipDoc.tracks, dur, {
                seedIn,
                seedOut,
              });
              if (!rec) {
                void alert(
                  seedIn != null || seedOut != null
                    ? 'Could not refine loop points near your marks.'
                    : 'Could not recommend loop points for this clip.',
                );
                return;
              }
              setTrimMarks({ id: selectedId, in: rec.in, out: rec.out });
              setPlaybackLoop(true);
              seekTo(rec.in);
              const gradeWord = rec.grade === 'good' ? 'Good' : rec.grade === 'fair' ? 'Fair' : 'Poor';
              setMotionStatus(
                `Loop suggestion: In ${rec.in.toFixed(2)}s → Out ${rec.out.toFixed(2)}s (${gradeWord}). ${rec.reason}. Okay to bake.`,
              );
            }}
            onApplyTrim={() => { void onApplyTrim(); }}
            onSmoothLoop={(windowSec) => { void onSmoothLoop(windowSec); }}
            onSpeed={(rate) => { void onSpeed(rate); }}
            onReverse={() => { void onReverse(); }}
            onStripRoot={() => { void onStripRoot(); }}
          />
        </div>
      </div>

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
        targetKind={targetKind}
        onTargetKindChange={(kind) => {
          void (async () => {
            if (!(await clipAuthoring.confirmDiscardClipDraft('Change target'))) return;
            setAnimationTargetKind(kind);
          })();
        }}
        weapons={weaponDefs}
        targetWeaponId={targetWeaponId}
        onTargetWeaponChange={(id) => {
          void (async () => {
            if (!(await clipAuthoring.confirmDiscardClipDraft('Change target weapon'))) return;
            setAnimationTargetWeapon(id);
            setSelectedPartId(WEAPON_CLIP_ANIM_ROOT);
          })();
        }}
        onSaveClip={() => { void clipAuthoring.saveClipDraft(); }}
        onUndoClip={clipAuthoring.undo}
        onRedoClip={clipAuthoring.redo}
        canUndoClip={clipAuthoring.canUndo}
        canRedoClip={clipAuthoring.canRedo}
        clipDirty={clipAuthoring.dirty}
        onNewClip={() => { void clipAuthoring.createWeaponClip(); }}
        canNewClip={targetKind === 'weapon' && Boolean(stagedWeapon)}
        selectedClip={clipDoc}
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
        onMeshyAutoRigTarget={onMeshyAutoRigTarget}
        hasMeshForAutoRig={Boolean(meshAsset?.path?.toLowerCase?.().endsWith('.glb'))}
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
        {...getPreviewIkProps(measuringRig)}
        {...previewIkStoreHandlers}
        onRenameClip={onRename}
        onDuplicateClip={() => { void onDuplicate(); }}
        onSaveAsClip={() => { void onSaveAs(); }}
        onApplyAiAuthoring={async (meta) => {
          if (!clipDoc?.id || !meta) return;
          if (meta.name && meta.name !== clipDoc.name) {
            setBusy(true);
            try {
              const result = await updateAnimation({
                id: clipDoc.id,
                name: meta.name,
              });
              setAnimIndex(result.index || { animations: [] });
              setDocState({ key: clipDoc.id, doc: result.animation || null });
            } catch (err) {
              await alert(err.message || String(err));
            } finally {
              setBusy(false);
            }
          }
          if (meta.sourcePrompt) setMotionPrompt(meta.sourcePrompt);
          if (typeof meta.loop === 'boolean') setPlaybackLoop(meta.loop);
        }}
        onDeleteClip={onDelete}
        previewUi={previewUi}
        onPreviewUiChange={(partial) => setPreviewUi((s) => ({ ...s, ...partial }))}
        previewStats={previewStats}
      />
    </div>
  );
}
