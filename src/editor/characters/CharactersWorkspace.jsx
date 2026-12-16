import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { useAssetBrowser } from '../assets/AssetBrowserContext.jsx';
import {
  appliedPreviewSky,
  getPreviewSkyPrefs,
  setPreviewSkyPrefs,
  subscribePreviewSkyPrefs,
} from '../materials/previewSkyPrefs.js';
import { PreviewSkyOverlay } from '../materials/PreviewSkyOverlay.jsx';
import { useEditor } from '../EditorContext.jsx';
import { useEditorSettings } from '../EditorSettingsContext.jsx';
import { useEditorDialogs } from '../../ui/dialogs/EditorDialogContext.jsx';
import { useEditorContextMenu } from '../../ui/contextMenu/EditorContextMenu.jsx';
import { useAssetReferences } from '../assets/useAssetReferences.js';
import { tutorialProps } from '../../ui/hoverHelp/helpProps.js';
import {
  getMeasuringRigState,
  getPreviewIkProps,
  previewIkStoreHandlers,
  setShowCameraViewVisible,
  subscribeMeasuringRig,
} from '../layout/measuringRigStore.js';
import { openEncyclopedia } from '../../ui/hoverHelp/encyclopediaUiStore.js';
import { ASSET_KINDS, listByKind } from '../../assets/AssetRegistry.js';
import {
  DEFAULT_CONTROLLER_ASSET_ID,
  normalizePlayControllerDefinition,
} from '../../assets/playControllerAssets.js';
import {
  DEFAULT_CHARACTER_RAGDOLL,
  mergeCharacterPlay,
  normalizeCharacterRagdoll,
} from '../../characters/characterSchema.js';
import {
  createDefaultPlayerPawnHierarchy,
  listCollisionShapes,
  normalizePlayerPawnHierarchy,
  updatePawnNode,
} from '../../characters/playerPawnHierarchy.js';
import {
  applyRagdollPresetToCharacter,
  findRagdollPreset,
  listMergedRagdollPresets,
  ragdollSettingsFromSource,
} from '../../characters/ragdollPresets.js';
import {
  findRagdollHitAction,
  ragdollSettingsFromHitAction,
  randomizeNaturalRagdollDeath,
} from '../../characters/ragdollHitActions.js';
import { mergeWorldPlay } from '../../core/worldPlay.js';
import {
  createCharacter,
  createRagdollPreset,
  deleteCharacter,
  deleteRagdollPreset,
  listCharacters,
  listRagdollPresets,
  updateCharacter,
} from '../../io/charactersClient.js';
import { MeshyModelPreview } from '../meshy/MeshyModelPreview.jsx';
import { PREVIEW_TEST_CLIP_META } from '../meshy/previewTestClips.js';
import {
  getCharactersUiState,
  setCharactersSelection,
  setControllersSelection,
  subscribeCharactersUi,
} from './charactersUiStore.js';
import { CameraViewWindow } from './CameraViewWindow.jsx';
import { CharactersInspectorPanel } from './CharactersInspectorPanel.jsx';
import { DefaultPawnCylinderPreview } from './DefaultPawnCylinderPreview.jsx';
import { PawnHierarchyPanel } from './PawnHierarchyPanel.jsx';
import {
  isSkeletalMeshAsset,
  listSkeletalCharacterChoices,
  listSkeletalMeshChoices,
} from './skeletalMeshAssets.js';

/**
 * Characters — controllers (default Play pawn) + body/rig library.
 * Motion prompting and clip library live in the Animation workspace.
 */
export function CharactersWorkspace() {
  const {
    registry,
    refreshRegistry,
    createNewController,
    getControllerDefinition,
    saveControllerDefinition,
  } = useAssetBrowser();
  const { prompt, confirm, alert } = useEditorDialogs();
  const { openFromEvent } = useEditorContextMenu();
  const { confirmDelete, findReferences, referencesMenuItem } = useAssetReferences();
  const { gridSize, gridSnap, gizmoSpace } = useEditor();
  const { settings: editorSettings } = useEditorSettings();
  const [index, setIndex] = useState({ characters: [] });
  const selectedId = useSyncExternalStore(
    subscribeCharactersUi,
    () => getCharactersUiState().selectedId,
    () => null,
  );
  const selectedControllerId = useSyncExternalStore(
    subscribeCharactersUi,
    () => getCharactersUiState().selectedControllerId,
    () => DEFAULT_CONTROLLER_ASSET_ID,
  );
  const [controllerDoc, setControllerDoc] = useState(null);
  const [controllerOverride, setControllerOverride] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [playState, setPlayState] = useState({ key: null, clip: null });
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
  const [cameraViewCanvas, setCameraViewCanvas] = useState(null);
  const onCameraViewCanvasReady = useCallback((canvas) => {
    setCameraViewCanvas(canvas);
  }, []);
  /** Optimistic ragdoll tuning so preview/UI update before JSON refresh returns. */
  const [ragdollOverride, setRagdollOverride] = useState(null);
  /**
   * Preview-only ragdoll session (never persisted):
   * - Armed = Enable checkbox (hit buttons live; character stays standing)
   * - Physics = limp sim running (starts on Punch / Kick / …, not on Enable)
   */
  const [ragdollArmed, setRagdollArmed] = useState(false);
  const [ragdollPhysics, setRagdollPhysics] = useState(false);
  const [ragdollShowCollision, setRagdollShowCollision] = useState(true);
  /** Red aim line in the preview (session-only). */
  const [ragdollShowShotTrace, setRagdollShowShotTrace] = useState(false);
  /** Aim shove from preview camera look XZ (session-only). */
  const [ragdollNavAim, setRagdollNavAim] = useState(false);
  /** Preview clock — session-only so scrubbing a slider does not thrash saves. */
  const [ragdollSimSpeed, setRagdollSimSpeed] = useState(1);
  const pawnPreviewApiRef = useRef(null);
  const [ragdollRestartNonce, setRagdollRestartNonce] = useState(0);
  const [ragdollPresetId, setRagdollPresetId] = useState('builtin:default');
  const [userRagdollPresets, setUserRagdollPresets] = useState([]);
  const ragdollPersistGenRef = useRef(0);
  const controllerPersistGenRef = useRef(0);
  const [ragdollHitNonce, setRagdollHitNonce] = useState(0);
  const [ragdollHitSettings, setRagdollHitSettings] = useState(null);
  /** Shared between Hierarchy list and the 3D translate gizmo. */
  const [pawnNodeId, setPawnNodeId] = useState('collision_body');

  const refresh = useCallback(async () => {
    try {
      const result = await listCharacters();
      setIndex(result.index || { characters: [] });
      setError(null);
    } catch (err) {
      setError(err.message || String(err));
    }
  }, []);

  const ragdollPresets = useMemo(
    () => listMergedRagdollPresets(userRagdollPresets),
    [userRagdollPresets],
  );

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [chars, presets] = await Promise.all([
          listCharacters(),
          listRagdollPresets().catch(() => ({ index: { presets: [] } })),
        ]);
        if (!cancelled) {
          setIndex(chars.index || { characters: [] });
          setUserRagdollPresets(presets.index?.presets || []);
          setError(null);
        }
      } catch (err) {
        if (!cancelled) setError(err.message || String(err));
      }
      if (!cancelled) void refreshRegistry?.();
    })();
    return () => { cancelled = true; };
  }, [refreshRegistry]);

  const allMeshes = useMemo(
    () => listByKind(registry, ASSET_KINDS.mesh),
    [registry],
  );
  const skeletalMeshes = useMemo(
    () => allMeshes.filter(isSkeletalMeshAsset),
    [allMeshes],
  );

  const selected = useMemo(
    () => (index.characters || []).find((c) => c.id === selectedId) || null,
    [index.characters, selectedId],
  );

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const id = selectedControllerId || DEFAULT_CONTROLLER_ASSET_ID;
      try {
        const def = await getControllerDefinition?.(id);
        if (!cancelled) {
          setControllerDoc(def ? normalizePlayControllerDefinition(def) : null);
          setControllerOverride(null);
        }
      } catch {
        if (!cancelled) {
          setControllerDoc(null);
          setControllerOverride(null);
        }
      }
    })();
    return () => { cancelled = true; };
  }, [selectedControllerId, getControllerDefinition, registry]);

  const activeController = useMemo(() => {
    if (!controllerDoc && !controllerOverride) return null;
    return normalizePlayControllerDefinition({
      ...controllerDoc,
      ...controllerOverride,
      id: controllerOverride?.id || controllerDoc?.id,
      pawn: controllerOverride?.pawn || controllerDoc?.pawn,
      play: controllerOverride?.play || controllerDoc?.play,
    });
  }, [controllerDoc, controllerOverride]);

  // Controllers preview always uses the active controller hierarchy. Selecting a
  // Character only swaps the skeletal mesh on the Mesh node (acceptance).
  const activePawn = useMemo(() => {
    if (activeController?.pawn) return normalizePlayerPawnHierarchy(activeController.pawn);
    return createDefaultPlayerPawnHierarchy();
  }, [activeController]);

  const primaryCollision = useMemo(() => {
    const shapes = listCollisionShapes(activePawn);
    return shapes[0] || null;
  }, [activePawn]);

  // Boom/camera preview follows the controller Play settings, not the Character's.
  const previewPlay = useMemo(() => {
    if (activeController?.play) return activeController.play;
    return null;
  }, [activeController]);

  const hierarchyMeshAssetId = useMemo(() => {
    const node = activePawn?.nodes?.find((n) => n.id === 'mesh') || null;
    return node?.meshAssetId || null;
  }, [activePawn]);

  const meshChoices = useMemo(
    () => listSkeletalMeshChoices(
      allMeshes,
      selected?.meshAssetId || hierarchyMeshAssetId,
    ),
    [allMeshes, selected?.meshAssetId, hierarchyMeshAssetId],
  );

  const characterChoices = useMemo(
    () => listSkeletalCharacterChoices(index.characters || [], allMeshes, selectedId),
    [index.characters, allMeshes, selectedId],
  );

  const meshAsset = useMemo(() => {
    // Character mesh wins while a Character is selected; hierarchy override is for controller-only.
    const id = selected?.meshAssetId || hierarchyMeshAssetId || null;
    return id ? allMeshes.find((m) => m.id === id) : null;
  }, [hierarchyMeshAssetId, selected, allMeshes]);
  const currentMeshIsSkeletal = Boolean(meshAsset && isSkeletalMeshAsset(meshAsset));

  const meshPreviewUrl = meshAsset?.path ? `/assets/${meshAsset.path}` : null;
  const playKey = `${selectedId || ''}|${meshPreviewUrl || ''}`;
  const playingClip = playState.key === playKey ? playState.clip : null;

  useEffect(() => {
    if (meshPreviewUrl) return;
    setPreviewStats(null);
  }, [meshPreviewUrl]);

  useEffect(() => {
    setRagdollOverride(null);
    setRagdollArmed(false);
    setRagdollPhysics(false);
    setRagdollShowCollision(true);
    setRagdollShowShotTrace(false);
    setRagdollNavAim(false);
    setRagdollSimSpeed(1);
  }, [selectedId]);

  const ragdoll = useMemo(
    () => normalizeCharacterRagdoll(ragdollOverride ?? selected?.ragdoll ?? DEFAULT_CHARACTER_RAGDOLL),
    [ragdollOverride, selected?.ragdoll],
  );
  /** Physics running in the preview (not the Enable checkbox alone). */
  const ragdollActive = ragdollPhysics;

  const onNew = async () => {
    if (!skeletalMeshes.length) {
      await alert(
        'Import a skinned / rigged mesh first (Tripo or Meshy Auto-rig, then Import Model). '
        + 'Characters only accept skeletal assets.',
      );
      return;
    }
    const name = await prompt('Character name', {
      title: 'New Character',
      initialValue: 'Character',
    });
    if (!name) return;
    const meshId = skeletalMeshes[0].id;
    setBusy(true);
    try {
      const result = await createCharacter({
        name,
        meshAssetId: meshId,
      });
      await refresh();
      setCharactersSelection(result.character.id);
    } catch (err) {
      await alert(err.message || String(err));
    } finally {
      setBusy(false);
    }
  };

  const onRename = async (item = null) => {
    const target = item || selected;
    if (!target) return;
    if (item?.id && item.id !== selectedId) setCharactersSelection(item.id);
    const name = await prompt('Character name', {
      title: 'Rename Character',
      initialValue: target.name,
    });
    if (!name || name === target.name) return;
    setBusy(true);
    try {
      await updateCharacter({ id: target.id, name });
      await refresh();
    } catch (err) {
      await alert(err.message || String(err));
    } finally {
      setBusy(false);
    }
  };

  const onChangeMesh = async (meshAssetId) => {
    if (!selected) return;
    if (!meshAssetId) {
      await alert('Characters need a skeletal mesh. Pick one from the list.');
      return;
    }
    setBusy(true);
    try {
      await updateCharacter({ id: selected.id, meshAssetId });
      await refresh();
    } catch (err) {
      await alert(err.message || String(err));
    } finally {
      setBusy(false);
    }
  };

  const patchCharacter = async (patch) => {
    if (!selected) return false;
    setBusy(true);
    try {
      await updateCharacter({ id: selected.id, ...patch });
      await refresh();
      return true;
    } catch (err) {
      await alert(err.message || String(err));
      return false;
    } finally {
      setBusy(false);
    }
  };

  const onChangeRagdoll = (partial) => {
    if (!selected) return;
    // Enable is preview session state only — never write it into character JSON.
    if (partial && Object.prototype.hasOwnProperty.call(partial, 'enabled')) {
      const on = partial.enabled === true;
      setRagdollArmed(on);
      if (!on) setRagdollPhysics(false);
      if (on) setPlayState({ key: playKey, clip: null });
      const rest = { ...partial };
      delete rest.enabled;
      if (Object.keys(rest).length === 0) return;
      partial = rest;
    }
    const next = normalizeCharacterRagdoll({
      ...ragdoll,
      ...partial,
      enabled: false,
    });
    setRagdollOverride(next);
    const gen = ++ragdollPersistGenRef.current;
    const characterId = selected.id;
    const toSave = { ...ragdollSettingsFromSource(next), enabled: false };
    // Persist without a full list refresh — refresh() was racing pad/scrub clicks
    // and briefly emptying the Character dropdown.
    void (async () => {
      let saved = false;
      try {
        await updateCharacter({ id: characterId, ragdoll: toSave });
        setIndex((prev) => ({
          ...prev,
          characters: (prev.characters || []).map((c) => (
            c.id === characterId ? { ...c, ragdoll: toSave } : c
          )),
        }));
        saved = true;
      } catch (err) {
        // Keep the local override so the preview still reflects the sliders if disk save fails.
        if (gen === ragdollPersistGenRef.current) {
          await alert(`Could not save ragdoll settings: ${err.message || String(err)}`);
        }
      } finally {
        if (saved && gen === ragdollPersistGenRef.current) setRagdollOverride(null);
      }
    })();
  };

  const onRestartRagdoll = () => {
    if (!ragdollPhysics) return;
    setPlayState({ key: playKey, clip: null });
    setRagdollRestartNonce((n) => n + 1);
  };

  /** Standing restore — stops the limp but keeps Enable so hits stay armed. */
  const onResetRagdollPreview = useCallback(() => {
    setRagdollPhysics(false);
  }, []);

  /** Clear pad + natural random target / mild Force jitter — does not fire. */
  const onRandomizeRagdollHit = () => {
    setRagdollNavAim(false);
    onChangeRagdoll(randomizeNaturalRagdollDeath(ragdoll));
  };

  const onRagdollNavAimChange = (on) => {
    const next = Boolean(on);
    setRagdollNavAim(next);
    // Checking Nav aim should immediately show the live look ray while navigating.
    if (next) setRagdollShowShotTrace(true);
  };

  const onApplyRagdollHit = (actionId, strengthPatch = null) => {
    if (!ragdollArmed) return;
    const action = findRagdollHitAction(actionId);
    const fromAction = strengthPatch || ragdollSettingsFromHitAction(action) || {};
    setPlayState({ key: playKey, clip: null });
    // Start physics on the hit — Enable alone must not drop the character.
    // Direction-pad nudges while already limping also take this path.
    setRagdollPhysics(true);
    // Prefer the click patch (Force + aim) so we never read a stale scrub/pad state.
    const hit = {
      impulseStrength: Number.isFinite(fromAction.impulseStrength)
        ? fromAction.impulseStrength
        : ragdoll.impulseStrength,
      torqueStrength: Number.isFinite(fromAction.torqueStrength)
        ? fromAction.torqueStrength
        : ragdoll.torqueStrength,
      impulseUpBias: Number.isFinite(fromAction.impulseUpBias)
        ? fromAction.impulseUpBias
        : ragdoll.impulseUpBias,
      impulseAim: fromAction.impulseAim || ragdoll.impulseAim,
      impulseTarget: fromAction.impulseTarget || ragdoll.impulseTarget,
    };
    // Nav aim: shove along preview camera look (XZ), not the compass pad.
    // Preview also bakes dir on applyHit — this is a best-effort prefill.
    if (ragdollNavAim && actionId !== 'nudge') {
      const nav = pawnPreviewApiRef.current?.getRagdollNavAimDir?.();
      if (nav && Number.isFinite(nav.x) && Number.isFinite(nav.z)) {
        hit.shoveDirX = nav.x;
        hit.shoveDirZ = nav.z;
        // Non-random aim so resolveDeathImpulse prefers shoveDirX/Z.
        hit.impulseAim = 'forward';
      } else {
        // Sentinel so preview delivery still prefers shoveDir over pad-random.
        hit.impulseAim = 'forward';
        hit.shoveDirX = 0;
        hit.shoveDirZ = 1;
      }
    }
    setRagdollHitSettings(hit);
    setRagdollHitNonce((n) => n + 1);
  };

  /** Preview left-click in Aim mode — same payload as the Apply button. */
  const onRagdollNavAimShoot = () => {
    onApplyRagdollHit('apply', {
      impulseStrength: ragdoll.impulseStrength,
      torqueStrength: ragdoll.torqueStrength,
      impulseUpBias: ragdoll.impulseUpBias,
      impulseAim: ragdoll.impulseAim,
      impulseTarget: ragdoll.impulseTarget,
    });
  };

  const onResetRagdollSettings = () => {
    setRagdollPresetId('builtin:default');
    onChangeRagdoll({ ...ragdollSettingsFromSource(DEFAULT_CHARACTER_RAGDOLL) });
  };

  const onApplyRagdollPreset = (presetId = ragdollPresetId) => {
    const preset = findRagdollPreset(ragdollPresets, presetId);
    if (!preset) return;
    setRagdollPresetId(preset.id);
    onChangeRagdoll(applyRagdollPresetToCharacter(ragdoll, preset.settings));
  };

  const onSaveRagdollPreset = async () => {
    if (!selected) return;
    const name = await prompt('Preset name', {
      title: 'Save Ragdoll Preset',
      initialValue: 'My limp',
    });
    if (name == null || !String(name).trim()) return;
    try {
      const result = await createRagdollPreset({
        name: String(name).trim(),
        settings: ragdollSettingsFromSource(ragdoll),
      });
      setUserRagdollPresets(result.index?.presets || []);
      if (result.preset?.id) setRagdollPresetId(result.preset.id);
    } catch (err) {
      await alert(err.message || String(err));
    }
  };

  const onDeleteRagdollPreset = async () => {
    const preset = findRagdollPreset(ragdollPresets, ragdollPresetId);
    if (!preset || preset.builtin) {
      await alert('Built-in presets cannot be deleted.');
      return;
    }
    const ok = await confirm(`Delete ragdoll preset “${preset.name}”?`, {
      title: 'Delete Preset',
      confirmLabel: 'Delete',
      tone: 'danger',
    });
    if (!ok) return;
    try {
      const result = await deleteRagdollPreset(preset.id);
      setUserRagdollPresets(result.index?.presets || []);
      setRagdollPresetId('builtin:default');
    } catch (err) {
      await alert(err.message || String(err));
    }
  };

  const onChangeHeight = (heightMeters) => {
    void patchCharacter({ heightMeters });
  };

  const onChangePlay = (partial) => {
    if (!selected) return;
    const play = mergeCharacterPlay(selected.play, partial);
    void patchCharacter({ play });
  };

  const persistController = useCallback((patch) => {
    const id = selectedControllerId || activeController?.id;
    if (!id || !saveControllerDefinition) return;
    const gen = ++controllerPersistGenRef.current;
    void (async () => {
      try {
        const result = await saveControllerDefinition(id, patch);
        if (gen === controllerPersistGenRef.current && result?.definition) {
          setControllerDoc(normalizePlayControllerDefinition(result.definition));
          setControllerOverride(null);
        }
        await refreshRegistry?.();
      } catch (err) {
        if (gen === controllerPersistGenRef.current) {
          await alert(`Could not save controller: ${err.message || String(err)}`);
        }
      }
    })();
  }, [
    selectedControllerId,
    activeController?.id,
    saveControllerDefinition,
    refreshRegistry,
    alert,
  ]);

  const onChangeControllerPlay = (partial) => {
    if (!activeController) return;
    const play = mergeWorldPlay(activeController.play, partial);
    setControllerOverride((prev) => ({
      ...(prev || activeController),
      play,
    }));
    persistController({ play });
  };

  const onChangePawn = (pawn) => {
    const next = normalizePlayerPawnHierarchy(pawn);
    if (!activeController) return;
    setControllerOverride((prev) => ({
      ...(prev || activeController),
      pawn: next,
    }));
    persistController({ pawn: next });
  };

  const onMovePawnNode = (nodeId, position) => {
    if (!nodeId || !position) return;
    onChangePawn(updatePawnNode(activePawn, nodeId, { position }));
  };

  const onChangeCollision = (partial) => {
    if (!primaryCollision) return;
    const next = updatePawnNode(activePawn, primaryCollision.id, partial);
    onChangePawn(next);
  };

  const onNewController = async () => {
    const name = await prompt('Controller name', {
      title: 'New Controller',
      initialValue: 'New Controller',
    });
    if (!name?.trim()) return;
    setBusy(true);
    try {
      const result = await createNewController({ name: name.trim() });
      await refreshRegistry?.();
      if (result?.asset?.id) setControllersSelection(result.asset.id);
    } catch (err) {
      await alert(err.message || String(err));
    } finally {
      setBusy(false);
    }
  };

  const onRenameController = async () => {
    if (!activeController) return;
    const name = await prompt('Controller name', {
      title: 'Rename Controller',
      initialValue: activeController.name,
    });
    if (!name?.trim() || name.trim() === activeController.name) return;
    setBusy(true);
    try {
      await saveControllerDefinition(activeController.id, { name: name.trim() });
      await refreshRegistry?.();
    } catch (err) {
      await alert(err.message || String(err));
    } finally {
      setBusy(false);
    }
  };

  const onDelete = async (item = null) => {
    const target = item || selected;
    if (!target) return;
    // Lists the animations (and anything else) that still use this character.
    const ok = await confirmDelete([target.id], {
      message: `Delete character “${target.name}”? The mesh asset is kept.`,
      title: 'Delete Character',
      tone: 'danger',
    });
    if (!ok) return;
    setBusy(true);
    try {
      await deleteCharacter(target.id);
      if (selectedId === target.id) setCharactersSelection(null);
      await refresh();
    } catch (err) {
      await alert(err.message || String(err));
    } finally {
      setBusy(false);
    }
  };

  const openDetailMenu = (event) => {
    if (event.target.closest('button, a, input, textarea, select, label')) return;
    // Preview RMB is freelook / Aim mode — never the character Rename/Delete menu.
    if (event.target.closest('.bb-characters__preview')) {
      event.preventDefault();
      return;
    }
    if (!selected) {
      openFromEvent(event, [
        { id: 'new-controller', label: 'New Controller…', onSelect: () => { void onNewController(); } },
        { id: 'new', label: 'New Character…', onSelect: () => { void onNew(); } },
      ]);
      return;
    }
    openFromEvent(event, [
      { id: 'rename', label: 'Rename…', onSelect: () => { void onRename(); } },
      { id: 'delete', label: 'Delete', onSelect: () => { void onDelete(); } },
      referencesMenuItem(selected.id),
      { id: 'sep', separator: true },
      {
        id: 'metrics',
        label: 'Metrics…',
        onSelect: () => { openEncyclopedia('building-set'); },
      },
    ]);
  };

  return (
    <div className="bb-workspace bb-characters" {...tutorialProps('workspace.characters')}>
      <aside className="bb-characters__left">
        <div className="bb-characters__left-pane bb-characters__left-hierarchy" {...tutorialProps('characters.pawn')}>
          {error && <p className="bb-muted is-bad bb-characters__left-hierarchy-empty">{error}</p>}
          <PawnHierarchyPanel
            pawn={activePawn}
            disabled={busy}
            onChange={onChangePawn}
            selectedId={pawnNodeId}
            onSelectNode={setPawnNodeId}
          />
        </div>
      </aside>

      <section className="bb-characters__detail" onContextMenu={openDetailMenu}>
        <div className="bb-characters__preview">
          <PreviewSkyOverlay
            sky={previewSkyUi.sky}
            onSkyChange={setPreviewSky}
            skyRotation={previewSkyUi.skyRotation}
            onSkyRotationChange={setPreviewSkyRotation}
          />
          <CameraViewWindow
            open={measuringRig.showCameraView}
            onClose={() => setShowCameraViewVisible(false)}
            onCanvasReady={onCameraViewCanvasReady}
          />
          {ragdollNavAim && !(selected && meshPreviewUrl && playingClip) ? (
            <div className="bb-characters__aim-mode" aria-live="polite">
              <div className="bb-characters__aim-mode-label">Aim mode</div>
              <div className="bb-characters__aim-mode-crosshair" aria-hidden="true">
                <span className="bb-characters__aim-mode-crosshair-h" />
                <span className="bb-characters__aim-mode-crosshair-v" />
                <span className="bb-characters__aim-mode-crosshair-ring" />
              </div>
              <div className="bb-characters__aim-mode-hint">
                {ragdollArmed ? 'Left-click to Apply' : 'Enable ragdoll, then left-click to Apply'}
              </div>
            </div>
          ) : null}
          {selected && meshPreviewUrl && playingClip ? (
            <MeshyModelPreview
              url={meshPreviewUrl}
              showChrome={false}
              enableRigOverlay
              enableScaleMarks
              scaleMarksChrome={false}
              playClipName={playingClip}
              disableRootMotion
              {...getPreviewIkProps(measuringRig)}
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
              showScaleMarks={measuringRig.show}
              classicOrbit={measuringRig.classicOrbit}
              showGround
              focusNonce={focusNonce}
              onStats={setPreviewStats}
            />
          ) : (
            <DefaultPawnCylinderPreview
              hierarchy={activePawn}
              play={previewPlay}
              meshUrl={meshPreviewUrl}
              selectedNodeId={pawnNodeId}
              onSelectNode={setPawnNodeId}
              onMoveNode={busy || ragdollActive ? null : onMovePawnNode}
              disabled={busy || ragdollActive}
              showScaleMarks={measuringRig.show}
              showRig={measuringRig.showRig}
              showWeights={measuringRig.showWeights}
              classicOrbit={measuringRig.classicOrbit}
              light={previewUi.light}
              sky={previewSkyUi.sky}
              skyRotation={previewSkyUi.skyRotation}
              cameraViewCanvas={
                measuringRig.showCameraView && !ragdollActive && !playingClip
                  ? cameraViewCanvas
                  : null
              }
              focusNonce={focusNonce}
              gridSize={gridSize}
              gridSnap={gridSnap}
              rotationSnapDegrees={editorSettings.rotationSnapDegrees}
              scaleSnapIncrement={editorSettings.scaleSnapIncrement}
              gizmoSpace={gizmoSpace}
              ragdollActive={ragdollActive}
              ragdollSettings={ragdoll}
              ragdollRestartNonce={ragdollRestartNonce}
              ragdollShowCollision={ragdollShowCollision}
              ragdollShowShotTrace={ragdollShowShotTrace}
              ragdollNavAim={ragdollNavAim}
              ragdollSimulationSpeed={ragdollSimSpeed}
              ragdollHitNonce={ragdollHitNonce}
              ragdollHitSettings={ragdollHitSettings}
              previewApiRef={pawnPreviewApiRef}
              onRagdollNavAimShoot={onRagdollNavAimShoot}
              onRagdollFailed={(message) => {
                setRagdollPhysics(false);
                setRagdollArmed(false);
                void alert(message || 'Could not start ragdoll.');
              }}
              onRagdollSettled={onResetRagdollPreview}
            />
          )}
        </div>
      </section>

      <CharactersInspectorPanel
        character={selected}
        controller={selected ? null : activeController}
        characterChoices={characterChoices}
        onSelectCharacter={(id) => { setCharactersSelection(id); }}
        onNewCharacter={() => { void onNew(); }}
        meshChoices={meshChoices}
        currentMeshIsSkeletal={currentMeshIsSkeletal}
        skeletalMeshCount={skeletalMeshes.length}
        testClips={PREVIEW_TEST_CLIP_META}
        busy={busy}
        playingClip={playingClip}
        onPlayClip={(name) => setPlayState({ key: playKey, clip: name })}
        onStopClip={() => setPlayState({ key: playKey, clip: null })}
        onChangeRagdoll={onChangeRagdoll}
        onRestartRagdoll={onRestartRagdoll}
        onApplyRagdollHit={onApplyRagdollHit}
        onRandomizeRagdollHit={onRandomizeRagdollHit}
        onResetRagdollPreview={onResetRagdollPreview}
        onResetRagdollSettings={onResetRagdollSettings}
        ragdollPresets={ragdollPresets}
        ragdollPresetId={ragdollPresetId}
        onRagdollPresetId={setRagdollPresetId}
        onApplyRagdollPreset={onApplyRagdollPreset}
        onSaveRagdollPreset={onSaveRagdollPreset}
        onDeleteRagdollPreset={onDeleteRagdollPreset}
        onChangeHeight={onChangeHeight}
        onChangeMesh={onChangeMesh}
        onChangePlay={onChangePlay}
        onChangeControllerPlay={onChangeControllerPlay}
        onRenameCharacter={() => { void onRename(); }}
        onApplyAiAuthoring={async (patch) => {
          if (!selected || !patch) return;
          if (patch.name && patch.name !== selected.name) {
            await patchCharacter({ name: patch.name });
          }
          if (patch.heightMeters !== undefined) {
            onChangeHeight(patch.heightMeters);
          }
          if (patch.ragdoll) {
            onChangeRagdoll(patch.ragdoll);
          }
          if (patch.play) {
            onChangePlay(patch.play);
          }
        }}
        onDeleteCharacter={() => { void onDelete(); }}
        onRenameController={() => { void onRenameController(); }}
        collisionShape={primaryCollision}
        onChangeCollision={onChangeCollision}
        onOpenMetrics={() => { openEncyclopedia('building-set'); }}
        onFindReferences={selected ? () => { findReferences(selected.id); } : null}
        ragdoll={ragdoll}
        ragdollEnabled={ragdollArmed}
        ragdollPhysicsActive={ragdollPhysics}
        ragdollShowCollision={ragdollShowCollision}
        onRagdollShowCollisionChange={setRagdollShowCollision}
        ragdollShowShotTrace={ragdollShowShotTrace}
        onRagdollShowShotTraceChange={setRagdollShowShotTrace}
        ragdollNavAim={ragdollNavAim}
        onRagdollNavAimChange={onRagdollNavAimChange}
        ragdollSimSpeed={ragdollSimSpeed}
        onRagdollSimSpeedChange={setRagdollSimSpeed}
        previewUi={previewUi}
        onPreviewUiChange={(partial) => setPreviewUi((s) => ({ ...s, ...partial }))}
        {...getPreviewIkProps(measuringRig)}
        {...previewIkStoreHandlers}
        previewStats={previewStats}
        onFocusPreview={() => setFocusNonce((n) => n + 1)}
      />
    </div>
  );
}
