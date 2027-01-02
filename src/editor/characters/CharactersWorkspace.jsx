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
import { mergeWorldPlay } from '../../core/worldPlay.js';
import {
  createCharacter,
  createRagdollPreset,
  deleteCharacter,
  deleteRagdollPreset,
  getCharacter,
  listCharacters,
  listRagdollPresets,
  updateCharacter,
} from '../../io/charactersClient.js';
import { MeshyModelPreview } from '../meshy/MeshyModelPreview.jsx';
import { PREVIEW_VIEWPORT_STORAGE } from '../preview/previewMultiViewport.js';
import { PREVIEW_TEST_CLIP_META } from '../meshy/previewTestClips.js';
import {
  allowCharactersPrefabChange,
  bindAvatarsControllerSwitchGuard,
  bindAvatarsPrefabSwitchGuard,
  getCharactersUiState,
  setCharactersSelection,
  setControllersSelection,
  subscribeCharactersUi,
} from './charactersUiStore.js';
import { useControllerDraft } from './useControllerDraft.js';
import { CameraViewWindow } from './CameraViewWindow.jsx';
import { CharactersInspectorPanel } from './CharactersInspectorPanel.jsx';
import { DefaultPawnCylinderPreview } from './DefaultPawnCylinderPreview.jsx';
import { PawnHierarchyPanel } from './PawnHierarchyPanel.jsx';
import {
  isSkeletalMeshAsset,
  listSkeletalCharacterChoices,
  listSkeletalMeshChoices,
} from './skeletalMeshAssets.js';
import {
  charactersPreviewDropFromDataTransfer,
  dataTransferHasCharactersPreviewDrop,
} from './charactersPreviewDrop.js';
import { characterMapDropFromDataTransfer } from './characterMapDrop.js';
import { useCharacterOwnedMap } from './useCharacterOwnedMap.js';
import { useDraftUndoHotkey } from '../useDraftUndoHotkey.js';
import { useAssetCloseGuard } from '../useAssetCloseGuard.js';
import { OwnedMapHierarchyPanel } from '../ownedMap/OwnedMapHierarchyPanel.jsx';
import { useOwnedMapHotkeys } from '../ownedMap/useOwnedMapHotkeys.js';
import { createPrefabSocket } from '../../prefabs/prefabSockets.js';
import { avatarsPrefabActive, useAvatarsActiveDocument } from './useAvatarsActiveDocument.js';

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
    getPrefabDefinition,
    getParticleDefinition,
    setStatus,
    assetResolver,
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
  const { activeDocument, activatePrefab, activateController } = useAvatarsActiveDocument(selectedId);
  const prefabBarActive = avatarsPrefabActive(selectedId, activeDocument);
  const [prefabSocketId, setPrefabSocketId] = useState(null);
  const [prefabBoneNames, setPrefabBoneNames] = useState([]);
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
  const focusNonce = 0;
  const [cameraViewCanvas, setCameraViewCanvas] = useState(null);
  const onCameraViewCanvasReady = useCallback((canvas) => {
    setCameraViewCanvas(canvas);
  }, []);
  /** Optimistic ragdoll tuning so preview/UI update before JSON refresh returns. */
  const [ragdollOverride, setRagdollOverride] = useState(null);
  /** Preview-only limp sim (never persisted) — starts on Apply / Aim click. */
  const [ragdollPhysics, setRagdollPhysics] = useState(false);
  const [ragdollShowCollision, setRagdollShowCollision] = useState(true);
  /** Red aim line in the preview (session-only). */
  const [ragdollShowShotTrace, setRagdollShowShotTrace] = useState(false);
  /** Aim shove from preview camera look XZ (session-only). */
  const [ragdollNavAim, setRagdollNavAim] = useState(false);
  /** Edit ragdoll joint mode on the main preview (session-only). */
  const [ragdollEditorOpen, setRagdollEditorOpen] = useState(false);
  const [selectedJointKey, setSelectedJointKey] = useState(null);
  const [ragdollOverlapCount, setRagdollOverlapCount] = useState(0);
  /** When on, settle after a hit auto-Resets standing (session-only). */
  const [ragdollAutoReset, setRagdollAutoReset] = useState(true);
  /** Preview clock — session-only so scrubbing a slider does not thrash saves. */
  const [ragdollSimSpeed, setRagdollSimSpeed] = useState(1);
  const rootRef = useRef(null);
  const pawnPreviewApiRef = useRef(null);
  const [ragdollRestartNonce, setRagdollRestartNonce] = useState(0);
  const [ragdollPresetId, setRagdollPresetId] = useState('builtin:default');
  const [userRagdollPresets, setUserRagdollPresets] = useState([]);
  const ragdollPersistGenRef = useRef(0);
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
  const characterMap = useCharacterOwnedMap({
    characterId: selected?.id || null,
    getPrefabDefinition,
    setStatus,
  });
  const controllerDraft = useControllerDraft({
    controllerId: selectedControllerId,
    getControllerDefinition,
    saveControllerDefinition,
    refreshRegistry,
    registry,
    alert,
    setStatus,
  });
  const activeController = controllerDraft.draftDoc;
  const prefabDirty = Boolean(selected && characterMap.dirty);
  const controllerDirty = Boolean(controllerDraft.dirty);
  const prefabDirtyRef = useRef(prefabDirty);
  const controllerDirtyRef = useRef(controllerDirty);
  const characterMapRef = useRef(characterMap);
  const controllerDraftRef = useRef(controllerDraft);
  const selectedRef = useRef(selected);
  const activeControllerRef = useRef(activeController);
  useEffect(() => {
    prefabDirtyRef.current = prefabDirty;
    controllerDirtyRef.current = controllerDirty;
    characterMapRef.current = characterMap;
    controllerDraftRef.current = controllerDraft;
    selectedRef.current = selected;
    activeControllerRef.current = activeController;
  });

  useAssetCloseGuard('charactersEditor', {
    label: prefabDirty && controllerDirty
      ? `${selected?.name || 'Character'} Prefab and ${activeController?.name || 'Controller'}`
      : (prefabDirty
        ? `${selected?.name || 'Character'} Prefab`
        : (activeController?.name || 'Controller')),
    dirty: prefabDirty || controllerDirty,
    saveAll: true,
    save: async () => {
      if (prefabDirty) {
        const prefab = await characterMap.save();
        if (!prefab) throw new Error('Could not save the character Prefab');
      }
      if (controllerDirty) await controllerDraft.save();
    },
    discard: () => {
      if (prefabDirty) characterMap.discard();
      if (controllerDirty) controllerDraft.discard();
    },
  });

  useEffect(() => bindAvatarsPrefabSwitchGuard({
    get label() {
      const name = selectedRef.current?.name;
      return name ? `${name} Prefab` : 'Character Prefab';
    },
    isDirty: () => prefabDirtyRef.current,
    save: async () => {
      const prefab = await characterMapRef.current.save();
      if (!prefab) throw new Error('Could not save the character Prefab');
      return prefab;
    },
    discard: () => characterMapRef.current.discard(),
  }), []);

  useEffect(() => bindAvatarsControllerSwitchGuard({
    get label() { return activeControllerRef.current?.name || 'Controller'; },
    isDirty: () => controllerDirtyRef.current,
    save: () => controllerDraftRef.current.save(),
    discard: () => controllerDraftRef.current.discard(),
  }), []);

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
    setRagdollPhysics(false);
    setRagdollShowCollision(true);
    setRagdollShowShotTrace(false);
    setRagdollNavAim(false);
    setRagdollAutoReset(true);
    setRagdollSimSpeed(1);
  }, [selectedId]);

  const ragdoll = useMemo(
    () => normalizeCharacterRagdoll(ragdollOverride ?? selected?.ragdoll ?? DEFAULT_CHARACTER_RAGDOLL),
    [ragdollOverride, selected?.ragdoll],
  );
  /** Physics running in the preview (after Apply / Aim click). */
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
    if (!(await allowCharactersPrefabChange())) return;
    const meshId = skeletalMeshes[0].id;
    setBusy(true);
    try {
      const result = await createCharacter({
        name,
        meshAssetId: meshId,
      });
      await refresh();
      setCharactersSelection(result.character.id, { force: true });
    } catch (err) {
      await alert(err.message || String(err));
    } finally {
      setBusy(false);
    }
  };

  const copySelectedCharacter = async (title) => {
    if (!selected) return;
    const name = await prompt('Character name', {
      title,
      initialValue: `${selected.name} Copy`,
    });
    if (!name) return;
    setBusy(true);
    try {
      if (characterMap.dirty) await characterMap.save();
      const loaded = await getCharacter(selected.id);
      const source = loaded.character || selected;
      const result = await createCharacter({
        name,
        meshAssetId: source.meshAssetId,
        heightMeters: source.heightMeters,
        meshyRigTaskId: source.meshyRigTaskId,
        settings: source.settings,
        ragdoll: source.ragdoll,
        play: source.play,
        pawn: source.pawn,
        copyMapFrom: source.id,
      });
      await refresh();
      // The Prefab was saved above, so there is nothing to ask about.
      setCharactersSelection(result.character.id, { force: true });
    } catch (err) {
      await alert(err.message || String(err));
    } finally {
      setBusy(false);
    }
  };

  const onDuplicate = () => copySelectedCharacter('Duplicate Character');
  const onSaveAs = () => copySelectedCharacter('Save Character As');

  const onRename = async (item = null) => {
    const target = item || selected;
    if (!target) return;
    if (item?.id && item.id !== selectedId && !(await setCharactersSelection(item.id))) return;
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

  const [previewDropHover, setPreviewDropHover] = useState(false);

  const onPreviewDragOver = (e) => {
    if (!dataTransferHasCharactersPreviewDrop(e.dataTransfer)) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
    if (!previewDropHover) setPreviewDropHover(true);
  };

  const onPreviewDragLeave = (e) => {
    if (e.currentTarget.contains(e.relatedTarget)) return;
    setPreviewDropHover(false);
  };

  const onPreviewDrop = (e) => {
    if (!dataTransferHasCharactersPreviewDrop(e.dataTransfer)) return;
    e.preventDefault();
    setPreviewDropHover(false);
    if (!selected) {
      setStatus?.('Select a character first, then drop onto the preview.');
      return;
    }
    const mapDrop = characterMapDropFromDataTransfer(e.dataTransfer, registry);
    if (mapDrop?.action === 'place') {
      void characterMap.placeDrop(mapDrop).then(async (placed) => {
        if (!placed) return;
        await characterMap.save();
        setStatus?.(`Placed “${mapDrop.label}” on ${selected.name}.`);
      }).catch((err) => setStatus?.(err.message || 'Could not place on the character Prefab.'));
      return;
    }
    if (mapDrop?.error && mapDrop.action !== 'assign-mesh') {
      const meshOnly = charactersPreviewDropFromDataTransfer(e.dataTransfer, registry);
      if (!meshOnly || meshOnly.error) {
        setStatus?.(mapDrop.error);
        return;
      }
    }
    const result = charactersPreviewDropFromDataTransfer(e.dataTransfer, registry);
    if (!result) return;
    if (result.error) {
      setStatus?.(result.error);
      return;
    }
    void onChangeMesh(result.meshAssetId).then(() => {
      setStatus?.(`Assigned “${result.label}” to ${selected.name}.`);
    });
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
    // `enabled` is session-only (Test ragdoll / Apply) — never persist it.
    const rest = { ...(partial || {}) };
    if (Object.prototype.hasOwnProperty.call(rest, 'enabled')) {
      delete rest.enabled;
      if (Object.keys(rest).length === 0) return;
    }
    const next = normalizeCharacterRagdoll({
      ...ragdoll,
      ...rest,
      enabled: false,
    });
    setRagdollOverride(next);
    const gen = ++ragdollPersistGenRef.current;
    const characterId = selected.id;
    const toSave = { ...ragdollSettingsFromSource(next), enabled: false };
    // Persist without a full list refresh — refresh() was racing scrub clicks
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

  /** Standing restore — stops the limp (Test ragdoll Aim mode can stay on). */
  const onResetRagdollPreview = useCallback(() => {
    setRagdollPhysics(false);
  }, []);

  const onRagdollNavAimChange = (on) => {
    const next = Boolean(on);
    setRagdollNavAim(next);
    if (next) {
      // Test ragdoll shows the live look ray; Apply / click starts physics.
      setRagdollShowShotTrace(true);
      setPlayState({ key: playKey, clip: null });
      // Aim and Edit share the preview pointer — close the editor while aiming.
      setRagdollEditorOpen(false);
    } else {
      setRagdollPhysics(false);
    }
  };

  const onRagdollEditorOpenChange = (on) => {
    const next = Boolean(on);
    setRagdollEditorOpen(next);
    if (next) {
      setRagdollNavAim(false);
      setPlayState({ key: playKey, clip: null });
    } else {
      setSelectedJointKey(null);
      setRagdollOverlapCount(0);
    }
  };

  /** Fire a limp hit. Optional patch overrides Force / aim / target for this shove. */
  const onApplyRagdollHit = (strengthPatch = null) => {
    const fromAction = strengthPatch && typeof strengthPatch === 'object' ? strengthPatch : {};
    setPlayState({ key: playKey, clip: null });
    // Physics starts on the hit — Test ragdoll alone must not drop the character.
    setRagdollPhysics(true);
    // Prefer the click patch (Force + aim) so we never read a stale scrub state.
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
    // Aim mode: shove along preview camera look (XZ).
    // Preview also bakes dir on applyHit — this is a best-effort prefill.
    if (ragdollNavAim) {
      const nav = pawnPreviewApiRef.current?.getRagdollNavAimDir?.();
      if (nav && Number.isFinite(nav.x) && Number.isFinite(nav.z)) {
        hit.shoveDirX = nav.x;
        hit.shoveDirZ = nav.z;
        // Non-random aim so resolveDeathImpulse prefers shoveDirX/Z.
        hit.impulseAim = 'forward';
      } else {
        hit.impulseAim = 'forward';
        hit.shoveDirX = 0;
        hit.shoveDirZ = 1;
      }
    }
    setRagdollHitSettings(hit);
    setRagdollHitNonce((n) => n + 1);
  };

  /** Preview left-click in Aim mode — highlighted bone is the shove target. */
  const onRagdollNavAimShoot = (opts = null) => {
    const target = opts?.impulseTarget || ragdoll.impulseTarget || 'hips';
    if (opts?.impulseTarget) {
      onChangeRagdoll({ impulseTarget: opts.impulseTarget });
    }
    onApplyRagdollHit({
      impulseStrength: ragdoll.impulseStrength,
      torqueStrength: ragdoll.torqueStrength,
      impulseUpBias: ragdoll.impulseUpBias,
      impulseAim: ragdoll.impulseAim,
      impulseTarget: target,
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

  const onChangeHeight = (heightMeters) => patchCharacter({ heightMeters });

  const onChangePlay = async (partial) => {
    if (!selected) return;
    const play = mergeCharacterPlay(selected.play, partial);
    await patchCharacter({ play });
  };

  const onChangeControllerPlay = (partial) => {
    if (!activeController) return;
    activateController();
    controllerDraft.commitPatch({ play: mergeWorldPlay(activeController.play, partial) });
  };

  const onChangePawn = (pawn) => {
    const next = normalizePlayerPawnHierarchy(pawn);
    if (!activeController) return;
    activateController();
    controllerDraft.commitPatch({ pawn: next });
  };

  const onMovePawnNode = (nodeId, position) => {
    if (!nodeId || !position) return;
    onChangePawn(updatePawnNode(activePawn, nodeId, { position }));
  };

  const onChangeCollision = (partial) => {
    if (!primaryCollision) return;
    activateController();
    const next = updatePawnNode(activePawn, primaryCollision.id, partial);
    controllerDraft.previewPatch({ pawn: next });
  };

  const onCollisionGestureStart = () => {
    activateController();
    controllerDraft.beginGesture();
  };
  const onCommitCollision = () => controllerDraft.commitGesture();
  const onCollisionGestureCancel = () => controllerDraft.cancelGesture();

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
      const result = await saveControllerDefinition(activeController.id, { name: name.trim() });
      controllerDraft.adoptSavedMeta(result?.definition);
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
      if (selectedId === target.id) setCharactersSelection(null, { force: true });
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
      { id: 'duplicate', label: 'Duplicate…', onSelect: () => { void onDuplicate(); } },
      { id: 'save-as', label: 'Save As…', onSelect: () => { void onSaveAs(); } },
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

  const addPrefabSocket = (parentId = null) => {
    const created = createPrefabSocket({
      name: 'Socket',
      parentId: parentId || null,
    });
    characterMap.commitSockets([...(characterMap.sockets || []), created]);
    characterMap.session.selectActor(null);
    setPrefabSocketId(created.id);
    activatePrefab();
    return created;
  };

  useDraftUndoHotkey({
    rootRef,
    undo: () => {
      if (prefabBarActive) {
        if (characterMap.canUndo) characterMap.undo();
        return;
      }
      if (controllerDraft.canUndo) controllerDraft.undo();
    },
    redo: () => {
      if (prefabBarActive) {
        if (characterMap.canRedo) characterMap.redo();
        return;
      }
      if (controllerDraft.canRedo) controllerDraft.redo();
    },
  });
  useOwnedMapHotkeys({
    rootRef,
    session: selected ? characterMap.session : null,
    enabled: Boolean(selected),
    onDelete: () => {
      if (!prefabSocketId) return false;
      characterMap.session.removeSocket(prefabSocketId);
      characterMap.commitSockets(characterMap.session.world.sockets, { record: false });
      setPrefabSocketId(null);
      return true;
    },
  });

  return (
    <div ref={rootRef} className="bb-workspace bb-characters" {...tutorialProps('workspace.characters')}>
      <aside className="bb-characters__left">
        <div
          className="bb-characters__left-pane bb-characters__left-hierarchy"
          {...tutorialProps('characters.pawn')}
          onPointerDown={() => { if (selected) activatePrefab(); }}
        >
          {error && <p className="bb-muted is-bad bb-characters__left-hierarchy-empty">{error}</p>}
          {selected ? (
            <OwnedMapHierarchyPanel
              collapseKey="characters.prefabHierarchy"
              rootLabel="character"
              session={characterMap.session}
              world={characterMap.world}
              selectedActorIds={characterMap.selectedActorIds}
              disabled={busy}
              characterConstruction
              sockets={characterMap.sockets}
              selectedSocketId={prefabSocketId}
              onSelectSocket={(id) => {
                activatePrefab();
                setPrefabSocketId(id);
                if (id) characterMap.session.selectActor(null);
              }}
              onAddSocket={addPrefabSocket}
              onRemoveSocket={(id) => {
                characterMap.session.removeSocket(id);
                characterMap.commitSockets(characterMap.session.world.sockets, { record: false });
                setPrefabSocketId((prev) => (prev === id ? null : prev));
              }}
              onRenameSocket={async (id) => {
                const current = (characterMap.sockets || []).find((socket) => socket.id === id);
                if (!current) return;
                const name = await prompt('Socket name', {
                  title: 'Rename',
                  initialValue: current.name,
                });
                if (name == null || name === current.name) return;
                characterMap.commitSockets((characterMap.sockets || []).map((socket) => (
                  socket.id === id ? { ...socket, name: String(name).trim() || socket.name } : socket
                )));
              }}
            />
          ) : (
            <PawnHierarchyPanel
              pawn={activePawn}
              disabled={busy}
              onChange={onChangePawn}
              selectedId={pawnNodeId}
              onSelectNode={(id) => {
                activateController();
                setPawnNodeId(id);
              }}
            />
          )}
        </div>
      </aside>

      <section className="bb-characters__detail" onContextMenu={openDetailMenu}>
        <div
          className={`bb-characters__preview${previewDropHover ? ' is-drop-target' : ''}`}
          onDragOver={onPreviewDragOver}
          onDragLeave={onPreviewDragLeave}
          onDrop={onPreviewDrop}
        >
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
              <div className="bb-characters__aim-mode-hint">
                Hover a bone · left-click to Apply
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
              multiViewportStorageKey={PREVIEW_VIEWPORT_STORAGE.characters}
              previewChips="characters"
              playClipName={playingClip}
              disableRootMotion
              {...getPreviewIkProps(measuringRig)}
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
              onBoneNames={setPrefabBoneNames}
              characterPrefabWorld={characterMap.world}
              characterPrefabSockets={characterMap.sockets}
              characterPrefabRevision={characterMap.revision}
              getMeshUrl={assetResolver?.getMeshUrl}
              getParticleDefinition={getParticleDefinition}
              resolveTextureUrl={assetResolver?.getTextureUrl}
            />
          ) : (
            <DefaultPawnCylinderPreview
              hierarchy={activePawn}
              play={previewPlay}
              meshUrl={meshPreviewUrl}
              multiViewportStorageKey={PREVIEW_VIEWPORT_STORAGE.characters}
              selectedNodeId={pawnNodeId}
              onSelectNode={(id) => {
                activateController();
                setPawnNodeId(id);
              }}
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
              ragdollJointEdit={ragdollEditorOpen}
              selectedJointKey={selectedJointKey}
              onSelectJointKey={setSelectedJointKey}
              onRagdollOverlapCount={setRagdollOverlapCount}
              ragdollAutoReset={ragdollAutoReset}
              ragdollSimulationSpeed={ragdollSimSpeed}
              ragdollHitNonce={ragdollHitNonce}
              ragdollHitSettings={ragdollHitSettings}
              previewApiRef={pawnPreviewApiRef}
              onRagdollNavAimShoot={onRagdollNavAimShoot}
              onRagdollFailed={(message) => {
                setRagdollPhysics(false);
                void alert(message || 'Could not start ragdoll.');
              }}
              onRagdollSettled={ragdollAutoReset ? onResetRagdollPreview : null}
              mapWorld={characterMap.world}
              mapSockets={characterMap.sockets}
              mapRevision={characterMap.revision}
              getMeshUrl={assetResolver?.getMeshUrl}
              getParticleDefinition={getParticleDefinition}
              resolveTextureUrl={assetResolver?.getTextureUrl}
              onBoneNames={setPrefabBoneNames}
            />
          )}
        </div>
      </section>

      <CharactersInspectorPanel
        character={selected}
        controller={activeController}
        activeDocument={activeDocument}
        onActivatePrefab={activatePrefab}
        onActivateController={activateController}
        characterChoices={characterChoices}
        onSelectCharacter={(id) => { setCharactersSelection(id); }}
        onNewCharacter={() => { void onNew(); }}
        meshChoices={meshChoices}
        meshAsset={meshAsset}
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
        prefabSession={selected ? characterMap.session : null}
        prefabWorld={selected ? characterMap.world : null}
        prefabSelectedActorIds={selected ? characterMap.selectedActorIds : []}
        prefabSockets={selected ? characterMap.sockets : []}
        prefabSelectedSocketId={selected ? prefabSocketId : null}
        prefabMeshes={allMeshes}
        prefabBoneNames={prefabBoneNames}
        getMeshUrl={assetResolver?.getMeshUrl}
        onChangePrefabSocket={(next) => {
          if (!next?.id) return;
          activatePrefab();
          characterMap.commitSockets((characterMap.sockets || []).map((socket) => (
            socket.id === next.id ? next : socket
          )));
        }}
        onChangePlay={onChangePlay}
        onChangeControllerPlay={onChangeControllerPlay}
        onRenameCharacter={() => { void onRename(); }}
        onDuplicateCharacter={() => { void onDuplicate(); }}
        onSaveAsCharacter={() => { void onSaveAs(); }}
        prefabDirty={Boolean(selected && characterMap.dirty)}
        canUndoPrefab={Boolean(selected && characterMap.canUndo)}
        canRedoPrefab={Boolean(selected && characterMap.canRedo)}
        onUndoPrefab={() => characterMap.undo()}
        onRedoPrefab={() => characterMap.redo()}
        onRevertPrefab={() => {
          if (!selected || !characterMap.dirty) return;
          void characterMap.reload().then(() => setStatus?.(`Reverted ${selected.name}'s Prefab.`));
        }}
        onSavePrefab={() => {
          if (!selected) return;
          void characterMap.save().then(() => setStatus?.(`Saved ${selected.name}'s Prefab.`));
        }}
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
        onCommitCollision={onCommitCollision}
        onCollisionGestureStart={onCollisionGestureStart}
        onCollisionGestureCancel={onCollisionGestureCancel}
        controllerDirty={controllerDirty}
        canUndoController={controllerDraft.canUndo}
        canRedoController={controllerDraft.canRedo}
        onUndoController={() => controllerDraft.undo()}
        onRedoController={() => controllerDraft.redo()}
        onSaveController={() => { void controllerDraft.save(); }}
        onRevertController={() => {
          if (!controllerDraft.dirty) return;
          controllerDraft.discard();
          setStatus?.(`Reverted ${activeController?.name || 'Controller'}.`);
        }}
        onOpenMetrics={() => { openEncyclopedia('building-set'); }}
        onFindReferences={selected ? () => { findReferences(selected.id); } : null}
        ragdoll={ragdoll}
        ragdollPhysicsActive={ragdollPhysics}
        ragdollShowCollision={ragdollShowCollision}
        onRagdollShowCollisionChange={setRagdollShowCollision}
        ragdollShowShotTrace={ragdollShowShotTrace}
        onRagdollShowShotTraceChange={setRagdollShowShotTrace}
        ragdollNavAim={ragdollNavAim}
        onRagdollNavAimChange={onRagdollNavAimChange}
        ragdollEditorOpen={ragdollEditorOpen}
        onRagdollEditorOpenChange={onRagdollEditorOpenChange}
        selectedJointKey={selectedJointKey}
        onSelectJointKey={setSelectedJointKey}
        ragdollOverlapCount={ragdollOverlapCount}
        ragdollAutoReset={ragdollAutoReset}
        onRagdollAutoResetChange={setRagdollAutoReset}
        ragdollSimSpeed={ragdollSimSpeed}
        onRagdollSimSpeedChange={setRagdollSimSpeed}
        previewUi={previewUi}
        onPreviewUiChange={(partial) => setPreviewUi((s) => ({ ...s, ...partial }))}
        {...getPreviewIkProps(measuringRig)}
        {...previewIkStoreHandlers}
        previewStats={previewStats}
      />
    </div>
  );
}
