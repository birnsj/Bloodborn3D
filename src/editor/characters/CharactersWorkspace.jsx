import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { useAssetBrowser } from '../assets/AssetBrowserContext.jsx';
import { useEditorDialogs } from '../../ui/dialogs/EditorDialogContext.jsx';
import { useEditorContextMenu } from '../../ui/contextMenu/EditorContextMenu.jsx';
import { tutorialProps } from '../../ui/hoverHelp/helpProps.js';
import { openEncyclopedia } from '../../ui/hoverHelp/encyclopediaUiStore.js';
import { ASSET_KINDS, listByKind } from '../../assets/AssetRegistry.js';
import {
  DEFAULT_CHARACTER_RAGDOLL,
  normalizeCharacterRagdoll,
} from '../../characters/characterSchema.js';
import {
  applyRagdollPresetToCharacter,
  findRagdollPreset,
  listMergedRagdollPresets,
  ragdollSettingsFromSource,
} from '../../characters/ragdollPresets.js';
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
  subscribeCharactersUi,
} from './charactersUiStore.js';
import { CharactersInspectorPanel } from './CharactersInspectorPanel.jsx';
import {
  isSkeletalMeshAsset,
  listSkeletalMeshChoices,
} from './skeletalMeshAssets.js';

/**
 * Characters — body/rig library: mesh, height, ragdoll, Show Rig / Metrics.
 * Motion prompting and clip library live in the Animation workspace.
 */
export function CharactersWorkspace() {
  const { registry, refreshRegistry } = useAssetBrowser();
  const { prompt, confirm, alert } = useEditorDialogs();
  const { openFromEvent } = useEditorContextMenu();
  const [index, setIndex] = useState({ characters: [] });
  const selectedId = useSyncExternalStore(
    subscribeCharactersUi,
    () => getCharactersUiState().selectedId,
    () => null,
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [playState, setPlayState] = useState({ key: null, clip: null });
  const [previewUi, setPreviewUi] = useState({
    viewMode: 'textured',
    light: 1,
    showRig: true,
    showScaleMarks: true,
  });
  const [previewStats, setPreviewStats] = useState(null);
  const [hasSkeleton, setHasSkeleton] = useState(false);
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
    setHasSkeleton(false);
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
      <LibraryCategoryList
        title="Characters"
        items={index.characters || []}
        selectedId={selectedId}
        onSelect={setCharactersSelection}
        library={index.library}
        onLibraryChange={onLibraryChange}
        categoryPrefix="ccat"
        emptyMessage="No characters yet. Auto-rig a Meshy character or New from a skeletal mesh."
        helpLibrary="characters.library"
        helpCategory="characters.category"
        helpCollapseAll="characters.collapseAll"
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

      <section className="bb-characters__detail" onContextMenu={openDetailMenu}>
        {selected ? (
          <div className="bb-characters__preview">
            {meshPreviewUrl ? (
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
                showRig={previewUi.showRig}
                onShowRigChange={(showRig) => setPreviewUi((s) => ({ ...s, showRig }))}
                showScaleMarks={previewUi.showScaleMarks}
                onShowScaleMarksChange={(showScaleMarks) => setPreviewUi((s) => ({ ...s, showScaleMarks }))}
                focusNonce={focusNonce}
                onStats={setPreviewStats}
                onHasSkeleton={setHasSkeleton}
              />
            ) : (
              <div className="bb-muted bb-characters__empty">Mesh asset missing from Content Browser.</div>
            )}
          </div>
        ) : (
          <div className="bb-muted bb-characters__empty">
            Select a character or create one from a Content Browser mesh / Meshy Auto-rig import.
          </div>
        )}
      </section>

      <CharactersInspectorPanel
        character={selected}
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
        onRenameCharacter={() => { void onRename(); }}
        onDeleteCharacter={() => { void onDelete(); }}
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
        hasSkeleton={hasSkeleton}
        onFocusPreview={() => setFocusNonce((n) => n + 1)}
      />
    </div>
  );
}
