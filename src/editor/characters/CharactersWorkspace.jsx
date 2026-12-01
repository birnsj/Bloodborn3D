import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { useAssetBrowser } from '../assets/AssetBrowserContext.jsx';
import { useEditorDialogs } from '../../ui/dialogs/EditorDialogContext.jsx';
import { useEditorContextMenu } from '../../ui/contextMenu/EditorContextMenu.jsx';
import { tutorialProps } from '../../ui/hoverHelp/helpProps.js';
import {
  getMeasuringRigState,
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
import { mergeWorldPlay } from '../../core/worldPlay.js';
import {
  createCharacter,
  createRagdollPreset,
  deleteCharacter,
  deleteRagdollPreset,
  listCharacters,
  listRagdollPresets,
  setCharacterLibrary,
  updateCharacter,
} from '../../io/charactersClient.js';
import { MeshyModelPreview } from '../meshy/MeshyModelPreview.jsx';
import { PREVIEW_TEST_CLIP_META } from '../meshy/previewTestClips.js';
import { LibraryCategoryList } from '../library/LibraryCategoryList.jsx';
import {
  getCharactersUiState,
  setCharactersSelection,
  setControllersSelection,
  subscribeCharactersUi,
} from './charactersUiStore.js';
import { IconController } from '../../ui/icons.jsx';
import { CharactersInspectorPanel } from './CharactersInspectorPanel.jsx';
import { DefaultPawnCylinderPreview } from './DefaultPawnCylinderPreview.jsx';
import { PawnHierarchyPanel } from './PawnHierarchyPanel.jsx';
import {
  isSkeletalMeshAsset,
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
  const [previewUi, setPreviewUi] = useState({
    viewMode: 'textured',
    light: 1,
    showScaleMarks: true,
  });
  const [previewStats, setPreviewStats] = useState(null);
  const [focusNonce, setFocusNonce] = useState(0);
  /** Optimistic ragdoll tuning so preview/UI update before JSON refresh returns. */
  const [ragdollOverride, setRagdollOverride] = useState(null);
  /** Preview-only — never persisted on the character document. */
  const [ragdollPreviewEnabled, setRagdollPreviewEnabled] = useState(false);
  const [ragdollShowCollision, setRagdollShowCollision] = useState(true);
  /** Preview clock — session-only so scrubbing a slider does not thrash saves. */
  const [ragdollSimSpeed, setRagdollSimSpeed] = useState(1);
  const [ragdollRestartNonce, setRagdollRestartNonce] = useState(0);
  const [ragdollPresetId, setRagdollPresetId] = useState('builtin:default');
  const [userRagdollPresets, setUserRagdollPresets] = useState([]);
  const ragdollPersistGenRef = useRef(0);
  const controllerPersistGenRef = useRef(0);
  /** Left rail: Controllers (default) | Characters | Hierarchy. */
  const [leftTab, setLeftTab] = useState('controllers');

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

  const controllerAssets = useMemo(
    () => listByKind(registry, ASSET_KINDS.controller),
    [registry],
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

  const activePawn = useMemo(() => {
    if (selected?.pawn) return normalizePlayerPawnHierarchy(selected.pawn);
    if (activeController?.pawn) return normalizePlayerPawnHierarchy(activeController.pawn);
    return createDefaultPlayerPawnHierarchy();
  }, [selected, activeController]);

  const primaryCollision = useMemo(() => {
    const shapes = listCollisionShapes(activePawn);
    return shapes[0] || null;
  }, [activePawn]);

  const meshChoices = useMemo(
    () => listSkeletalMeshChoices(allMeshes, selected?.meshAssetId),
    [allMeshes, selected?.meshAssetId],
  );

  const meshAsset = useMemo(
    () => (selected ? allMeshes.find((m) => m.id === selected.meshAssetId) : null),
    [selected, allMeshes],
  );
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
    setRagdollPreviewEnabled(false);
    setRagdollShowCollision(true);
    setRagdollSimSpeed(1);
  }, [selectedId]);

  const ragdoll = useMemo(
    () => normalizeCharacterRagdoll(ragdollOverride ?? selected?.ragdoll ?? DEFAULT_CHARACTER_RAGDOLL),
    [ragdollOverride, selected?.ragdoll],
  );
  const ragdollActive = ragdollPreviewEnabled;

  const onNew = async () => {
    if (!skeletalMeshes.length) {
      await alert(
        'Import a skinned / rigged mesh first (Meshy Auto-rig → Import Model). '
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
    if (!selected || !meshAssetId) return;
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
      setRagdollPreviewEnabled(on);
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
    // Persist without busy spinner so scrubbing stays responsive.
    void (async () => {
      let saved = false;
      try {
        await updateCharacter({ id: characterId, ragdoll: toSave });
        await refresh();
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
    if (!ragdollActive) return;
    setPlayState({ key: playKey, clip: null });
    setRagdollRestartNonce((n) => n + 1);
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
    if (selected) {
      void patchCharacter({ pawn: next });
      return;
    }
    if (!activeController) return;
    setControllerOverride((prev) => ({
      ...(prev || activeController),
      pawn: next,
    }));
    persistController({ pawn: next });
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
      setLeftTab('controllers');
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
    const ok = await confirm(`Delete character “${target.name}”? The mesh asset is kept.`, {
      title: 'Delete Character',
      confirmLabel: 'Delete',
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
      { id: 'sep', separator: true },
      {
        id: 'metrics',
        label: 'Metrics…',
        onSelect: () => { openEncyclopedia('building-set'); },
      },
    ]);
  };

  const onLibraryChange = async (library) => {
    try {
      const result = await setCharacterLibrary(library);
      setIndex(result.index || { characters: [], library });
    } catch (err) {
      await alert(err.message || String(err));
    }
  };

  return (
    <div className="bb-workspace bb-characters" {...tutorialProps('workspace.characters')}>
      <aside className="bb-characters__left">
        <div className="bb-characters__left-tabs" role="tablist" aria-label="Characters left panels">
          <button
            type="button"
            role="tab"
            className={`bb-characters__left-tab${leftTab === 'controllers' ? ' is-active' : ''}`}
            aria-selected={leftTab === 'controllers'}
            onClick={() => setLeftTab('controllers')}
            {...tutorialProps('characters.controllers')}
          >
            Controllers
          </button>
          <button
            type="button"
            role="tab"
            className={`bb-characters__left-tab${leftTab === 'characters' ? ' is-active' : ''}`}
            aria-selected={leftTab === 'characters'}
            onClick={() => setLeftTab('characters')}
            {...tutorialProps('characters.library')}
          >
            Characters
          </button>
          <button
            type="button"
            role="tab"
            className={`bb-characters__left-tab${leftTab === 'hierarchy' ? ' is-active' : ''}`}
            aria-selected={leftTab === 'hierarchy'}
            onClick={() => setLeftTab('hierarchy')}
            {...tutorialProps('characters.pawn')}
          >
            Hierarchy
          </button>
        </div>
        {leftTab === 'controllers' ? (
          <div className="bb-characters__left-pane" {...tutorialProps('characters.controllers')}>
            <LibraryCategoryList
              title="Controllers"
              items={controllerAssets.map((a) => ({
                id: a.id,
                name: a.name,
              }))}
              selectedId={selected ? null : selectedControllerId}
              onSelect={(id) => {
                setControllersSelection(id);
                setLeftTab('hierarchy');
              }}
              library={{
                itemOrder: [
                  'ctrlcat_builtin',
                  ...controllerAssets.filter((a) => a.meta?.builtin).map((a) => a.id),
                  'ctrlcat_custom',
                  ...controllerAssets.filter((a) => !a.meta?.builtin).map((a) => a.id),
                ],
                categories: {
                  ctrlcat_builtin: { name: 'Built-in' },
                  ctrlcat_custom: { name: 'Custom' },
                },
              }}
              categoryPrefix="ctrlcat"
              emptyMessage="No controllers. Create one to author the default Play pawn."
              helpLibrary="characters.controllers"
              helpCategory="characters.category"
              helpCollapseAll="characters.collapseAll"
              collapseStorageKey="characters.controllers"
              error={error}
              onNewItem={onNewController}
              newItemLabel="New Controller…"
              onRefresh={() => { void refreshRegistry?.(); }}
              renderMeta={() => (
                <span className="bb-characters__controller-icon" aria-hidden>
                  <IconController />
                </span>
              )}
              headerActions={(
                <button
                  type="button"
                  className="bb-btn bb-btn--ghost"
                  disabled={busy}
                  onClick={() => { void onNewController(); }}
                >
                  New
                </button>
              )}
            />
          </div>
        ) : leftTab === 'characters' ? (
          <div className="bb-characters__left-pane" {...tutorialProps('characters.library')}>
            <LibraryCategoryList
              title="Characters"
              items={index.characters || []}
              selectedId={selectedId}
              onSelect={(id) => {
                setCharactersSelection(id);
                setLeftTab('hierarchy');
              }}
              library={index.library}
              onLibraryChange={onLibraryChange}
              categoryPrefix="ccat"
              emptyMessage="No characters yet. Auto-rig a Meshy character or New from a skeletal mesh."
              helpLibrary="characters.library"
              helpCategory="characters.category"
              helpCollapseAll="characters.collapseAll"
              collapseStorageKey="characters.library"
              error={error}
              onRenameItem={(item) => onRename(item)}
              onDeleteItem={(item) => onDelete(item)}
              onNewItem={onNew}
              newItemLabel="New Character…"
              onRefresh={refresh}
              headerActions={(
                <button
                  type="button"
                  className="bb-btn bb-btn--ghost"
                  disabled={busy}
                  onClick={() => { void onNew(); }}
                >
                  New
                </button>
              )}
            />
          </div>
        ) : (
          <div className="bb-characters__left-pane bb-characters__left-hierarchy" {...tutorialProps('characters.pawn')}>
            <PawnHierarchyPanel
              pawn={activePawn}
              disabled={busy}
              onChange={onChangePawn}
            />
          </div>
        )}
      </aside>

      <section className="bb-characters__detail" onContextMenu={openDetailMenu}>
        <div className="bb-characters__preview">
          {leftTab === 'hierarchy' || leftTab === 'controllers' || !selected || !meshPreviewUrl ? (
            <DefaultPawnCylinderPreview
              hierarchy={activePawn}
              showScaleMarks={previewUi.showScaleMarks}
              light={previewUi.light}
              focusNonce={focusNonce}
            />
          ) : (
            <MeshyModelPreview
              url={meshPreviewUrl}
              showChrome={false}
              enableRigOverlay
              enableScaleMarks
              playClipName={playingClip}
              disableRootMotion
              ragdollActive={ragdollActive}
              ragdollSettings={ragdoll}
              ragdollRestartNonce={ragdollRestartNonce}
              ragdollShowCollision={ragdollShowCollision}
              ragdollSimulationSpeed={ragdollSimSpeed}
              viewMode={previewUi.viewMode}
              onViewModeChange={(viewMode) => setPreviewUi((s) => ({ ...s, viewMode }))}
              light={previewUi.light}
              onLightChange={(light) => setPreviewUi((s) => ({ ...s, light }))}
              rigChrome={false}
              showRig={measuringRig.showRig}
              showScaleMarks={previewUi.showScaleMarks}
              onShowScaleMarksChange={(showScaleMarks) => setPreviewUi((s) => ({ ...s, showScaleMarks }))}
              focusNonce={focusNonce}
              onStats={setPreviewStats}
            />
          )}
        </div>
      </section>

      <CharactersInspectorPanel
        character={selected}
        controller={selected ? null : activeController}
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
        onDeleteCharacter={() => { void onDelete(); }}
        onRenameController={() => { void onRenameController(); }}
        collisionShape={primaryCollision}
        onChangeCollision={onChangeCollision}
        onOpenMetrics={() => { openEncyclopedia('building-set'); }}
        ragdoll={ragdoll}
        ragdollEnabled={ragdollActive}
        ragdollShowCollision={ragdollShowCollision}
        onRagdollShowCollisionChange={setRagdollShowCollision}
        ragdollSimSpeed={ragdollSimSpeed}
        onRagdollSimSpeedChange={setRagdollSimSpeed}
        previewUi={previewUi}
        onPreviewUiChange={(partial) => setPreviewUi((s) => ({ ...s, ...partial }))}
        previewStats={previewStats}
        onFocusPreview={() => setFocusNonce((n) => n + 1)}
      />
    </div>
  );
}
