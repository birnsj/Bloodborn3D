import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ASSET_KINDS,
  findAsset,
  isSkyImageAsset,
  listByKind,
} from '../../assets/AssetRegistry.js';
import {
  normalizeSkySceneLevel,
  SKYBOX_EXPOSURE_MAX,
  SKYBOX_EXPOSURE_MIN,
  SKYBOX_INTENSITY_MAX,
  SKYBOX_PARALLAX_MAX,
  SKYBOX_PARALLAX_MIN,
  filterSkySceneLevelInput,
  isSkyboxDraftDirty,
  normalizeSkyboxDefinition,
  skyboxDefinitionForDuplicate,
  skyboxFromRegistryEntry,
} from '../../skybox/SkyboxDefinition.js';
import { SAVE_AS_LABEL, promptSaveAsName, saveAsPayload } from '../saveAs.js';
import { Collapsible, CollapsibleGroup } from '../../ui/Collapsible.jsx';
import { ScrubNumberInput } from '../../ui/ScrubNumberInput.jsx';
import { useEditorDialogs } from '../../ui/dialogs/EditorDialogContext.jsx';
import { useAssetBrowser } from '../assets/AssetBrowserContext.jsx';
import { useEditor } from '../EditorContext.jsx';
import { useLayout } from '../layout/LayoutContext.jsx';
import { activeSkyboxAssetId, findSkyboxActor } from '../../rules/skyboxActorRule.js';
import { SkyboxPreviewCanvas } from './SkyboxPreviewCanvas.jsx';
import { SkySceneWorkspacePreview } from './SkySceneWorkspacePreview.jsx';
import { SkyCropSection } from './SkyCropSection.jsx';
import { ConvertSkyHdrSection } from './ConvertSkyHdrSection.jsx';
import { DownloadSkySection } from './DownloadSkySection.jsx';
import { GenerateSkySection } from './GenerateSkySection.jsx';
import { SkyboxToolBar } from './SkyboxToolBar.jsx';
import {
  dataTransferHasSkyPreviewDrop,
  skyPreviewDropFromDataTransfer,
  skyPreviewPlaceableFromDataTransfer,
} from './skyboxPreviewDrop.js';
import { getSkyScenePreviewBridge } from './skyScenePreviewPlacement.js';
import {
  getSkyboxEditorAssetId,
  setSkyboxEditorAssetId,
  subscribeSkyboxEditorAsset,
} from './skyboxEditorSession.js';
import { pickDefaultSkyboxAssetId } from './useOpenSkyboxEditor.js';
import { registerSaveAllModule } from '../saveAllRegistry.js';
import { useDraftSaveHotkey } from '../useDraftSaveHotkey.js';
import { listSkyScenes } from '../../io/skySceneFileApi.js';
import { bareSkySceneName } from '../provider/levelSources.js';

const KEY_AXES = ['X', 'Y', 'Z'];

/**
 * Skybox Editor body: preview left, details right (dock float or host).
 * Sky scene mesh editing uses the Level dock via beginSkySceneSession (no nested editor).
 */
export function SkyboxWorkspace({ api = null } = {}) {
  const {
    registry,
    selectAsset,
    createNewSkybox,
    duplicateSkybox,
    saveSkyboxDefinition,
    setStatus,
    notify,
  } = useAssetBrowser();
  const {
    world,
    mode,
    placeEnvironment,
    placeMeshAsset,
    placePrefabAsset,
    isSkyScene,
    beginSkySceneSession,
    endSkySceneSession,
    saveLevel,
    saveSkySceneAs,
    levelName,
    isDirty: levelDirty,
    runtimeRef,
  } = useEditor();
  const { confirm, prompt } = useEditorDialogs();
  const { setWorkspaceLeaveGuard } = useLayout();
  const rootRef = useRef(null);
  const skySceneHoldIdRef = useRef('');
  const skySceneAutoKeyRef = useRef('');
  const [sessionId, setSessionId] = useState(getSkyboxEditorAssetId);
  const [baseline, setBaseline] = useState(null);
  const [draft, setDraft] = useState(null);
  const [saving, setSaving] = useState(false);
  const [previewDropHover, setPreviewDropHover] = useState(false);
  // null until the saved-scene list arrives, so a linked scene is not labeled unsaved first.
  const [skySceneOptions, setSkySceneOptions] = useState(null);

  useEffect(() => subscribeSkyboxEditorAsset(setSessionId), []);

  const refreshSkySceneOptions = useCallback(async () => {
    try {
      const scenes = await listSkyScenes();
      setSkySceneOptions(scenes.map((s) => s.name).filter(Boolean));
    } catch {
      setSkySceneOptions([]);
    }
  }, []);

  const selectedAssetId = sessionId || pickDefaultSkyboxAssetId(registry);

  const dirty = isSkyboxDraftDirty(baseline, draft);
  const registryRef = useRef(registry);
  const dirtyRef = useRef(dirty);
  const draftRef = useRef(draft);
  const baselineRef = useRef(baseline);
  const saveRef = useRef(null);
  useEffect(() => {
    registryRef.current = registry;
    dirtyRef.current = dirty;
  }, [registry, dirty]);
  useEffect(() => {
    draftRef.current = draft;
    baselineRef.current = baseline;
  }, [draft, baseline]);

  // Leaving Level while a sky scene is loaded in the shell: end the session first.
  useEffect(() => {
    if (!isSkyScene) return undefined;
    setWorkspaceLeaveGuard?.(async () => {
      const result = await endSkySceneSession();
      return result !== false;
    });
    return () => setWorkspaceLeaveGuard?.(null);
  }, [isSkyScene, endSkySceneSession, setWorkspaceLeaveGuard]);

  // Closing Sky Works (title-bar X or the top-bar tool button) unmounts this panel; dockview
  // panels have no close event. End an active sky session then (Stay keeps the sky world).
  const unmountedRef = useRef(false);
  const isSkySceneNowRef = useRef(isSkyScene);
  const endSkySceneRef = useRef(endSkySceneSession);
  useEffect(() => {
    isSkySceneNowRef.current = isSkyScene;
    endSkySceneRef.current = endSkySceneSession;
  }, [isSkyScene, endSkySceneSession]);
  useEffect(() => {
    unmountedRef.current = false;
    return () => {
      unmountedRef.current = true;
      if (isSkySceneNowRef.current) void endSkySceneRef.current?.();
    };
  }, []);

  const library = useMemo(
    () => listByKind(registry, ASSET_KINDS.skybox),
    [registry],
  );
  const hdrOptions = useMemo(
    () => listByKind(registry, ASSET_KINDS.texture).filter(isSkyImageAsset),
    [registry],
  );

  const selectedEntry = library.find((a) => a.id === selectedAssetId) || null;
  const savedStamp = selectedEntry?.updatedAt ?? null;

  const tabName = draft?.name || null;
  useEffect(() => {
    if (api && tabName) api.setTitle?.(tabName);
  }, [api, tabName]);

  useEffect(() => {
    if (!selectedEntry && library[0]) {
      setSkyboxEditorAssetId(library[0].id);
      selectAsset?.(library[0].id);
    }
  }, [selectedEntry, library, selectAsset]);

  const loadedIdRef = useRef(null);
  useEffect(() => {
    const entry = selectedAssetId ? findAsset(registryRef.current, selectedAssetId) : null;
    const def = entry?.kind === ASSET_KINDS.skybox ? skyboxFromRegistryEntry(entry) : null;
    const sameSkybox = loadedIdRef.current === selectedAssetId;
    loadedIdRef.current = selectedAssetId;
    setBaseline(def);
    setDraft((prev) => (sameSkybox && dirtyRef.current && prev ? prev : def));
  }, [selectedAssetId, savedStamp]);

  const patchDraft = useCallback((partial) => {
    setDraft((prev) => (prev ? normalizeSkyboxDefinition({ ...prev, ...partial }) : prev));
  }, []);

  const patchLighting = useCallback((partial) => {
    setDraft((prev) => (prev
      ? normalizeSkyboxDefinition({ ...prev, lighting: { ...prev.lighting, ...partial } })
      : prev));
  }, []);

  const endSkyIfNeeded = useCallback(async () => {
    if (!isSkyScene) return true;
    const result = await endSkySceneSession();
    return result !== false;
  }, [isSkyScene, endSkySceneSession]);

  const discardOk = useCallback(async (title, message, confirmLabel) => {
    if (!(await endSkyIfNeeded())) return false;
    if (!dirtyRef.current) return true;
    return confirm(message, { title, confirmLabel });
  }, [confirm, endSkyIfNeeded]);

  const onSelect = useCallback(async (id) => {
    if (id === selectedAssetId) return;
    if (!(await discardOk('Unsaved skybox', 'Discard unsaved changes and switch skybox?', 'Switch'))) return;
    setSkyboxEditorAssetId(id || null);
    selectAsset?.(id || null);
  }, [discardOk, selectAsset, selectedAssetId]);

  const onCreate = useCallback(async () => {
    if (!(await discardOk('Unsaved skybox', 'Discard unsaved changes and create a new skybox?', 'Create'))) return;
    const result = await createNewSkybox({ name: 'New Skybox' });
    if (result?.asset?.id) setSkyboxEditorAssetId(result.asset.id);
  }, [createNewSkybox, discardOk]);

  const onDuplicate = useCallback(async () => {
    if (!draft?.id) return;
    if (!(await discardOk('Unsaved skybox', 'Discard unsaved changes and duplicate the saved skybox?', 'Duplicate'))) return;
    const result = await duplicateSkybox(draft.id);
    if (result?.asset?.id) setSkyboxEditorAssetId(result.asset.id);
  }, [discardOk, draft, duplicateSkybox]);

  const onSave = useCallback(async () => {
    // While editing a sky scene, Library Save also writes the sky-scene level (meshes).
    // Otherwise placing a box only dirties the level and the draft Save stays greyed out.
    const needSkyLevel = isSkyScene && levelDirty;
    const needDraft = Boolean(draft?.id && dirtyRef.current);
    if (!needSkyLevel && !needDraft) return;
    setSaving(true);
    setStatus(needSkyLevel ? 'Saving sky scene…' : 'Saving skybox…');
    try {
      if (needSkyLevel) {
        const written = await saveLevel();
        if (!written) return;
        await refreshSkySceneOptions();
      }
      if (draftRef.current?.id && dirtyRef.current) {
        const current = draftRef.current;
        const result = await saveSkyboxDefinition(current.id, current);
        const next = normalizeSkyboxDefinition(result?.definition || current);
        setBaseline(next);
        setDraft(next);
        setStatus(`Saved skybox ${next.name}.`);
      }
    } catch (err) {
      notify?.(err.message || 'Save failed');
      throw err;
    } finally {
      setSaving(false);
    }
  }, [draft, isSkyScene, levelDirty, notify, refreshSkySceneOptions, saveLevel, saveSkyboxDefinition, setStatus]);

  // The draft, unsaved edits included, becomes a new skybox; the open one stays as last saved.
  // A sky scene being edited is written first so the copy links the meshes on disk.
  const onSaveAs = useCallback(async () => {
    const current = draftRef.current;
    if (!current?.id) return;
    const needSkyLevel = isSkyScene && levelDirty;
    if (needSkyLevel && mode === 'play') {
      setStatus('Stop Play before saving.');
      return;
    }
    const name = await promptSaveAsName(prompt, { kindLabel: 'Skybox', currentName: current.name });
    if (!name) return;
    setSaving(true);
    setStatus('Saving skybox as…');
    try {
      if (needSkyLevel) {
        const written = await saveLevel();
        if (!written) return;
        await refreshSkySceneOptions();
      }
      const result = await createNewSkybox(saveAsPayload(skyboxDefinitionForDuplicate(current), name));
      if (result?.asset?.id) setSkyboxEditorAssetId(result.asset.id);
    } catch (err) {
      notify?.(err.message || 'Save As failed');
    } finally {
      setSaving(false);
    }
  }, [createNewSkybox, isSkyScene, levelDirty, mode, notify, prompt, refreshSkySceneOptions, saveLevel, setStatus]);

  useEffect(() => {
    saveRef.current = onSave;
  });

  useEffect(() => registerSaveAllModule({
    id: 'skybox-draft',
    label: 'Skybox',
    isDirty: () => dirtyRef.current,
    save: async () => {
      await saveRef.current?.();
    },
  }), []);

  useDraftSaveHotkey({
    rootRef,
    // Include sky-scene level dirt so Ctrl+S from this panel saves placed meshes too.
    dirty: dirty || (isSkyScene && levelDirty),
    saving,
    save: onSave,
    enabled: true,
  });

  const onRevert = useCallback(() => {
    if (baseline) setDraft(normalizeSkyboxDefinition(baseline));
  }, [baseline]);

  /**
   * Sets this skybox on the level's one Skybox actor. Saves the draft first, and asks before
   * replacing a different skybox already on the level. Placement goes through placeEnvironment,
   * the same undoable path as the creation toolbar and drag-and-drop.
   */
  const onExportToLevel = useCallback(async () => {
    if (!draft?.id || !world || isSkyScene) return;
    if (dirtyRef.current) {
      const save = await confirm('Save this skybox before exporting it to the level?', {
        title: 'Unsaved skybox',
        confirmLabel: 'Save and export',
        cancelLabel: 'Cancel',
      });
      if (!save) return;
      try {
        await onSave();
      } catch {
        return;
      }
    }
    const currentId = activeSkyboxAssetId(world);
    if (currentId && currentId !== draft.id) {
      const currentName = library.find((a) => a.id === currentId)?.name || currentId;
      const replace = await confirm(
        `This level already has the Skybox "${currentName}". Replace it with "${draft.name}"?`,
        { title: 'Replace level Skybox', confirmLabel: 'Replace', cancelLabel: 'Cancel' },
      );
      if (!replace) return;
    }
    const placed = placeEnvironment?.('skybox', { x: 0, y: 0, z: 0 }, { skyboxAssetId: draft.id });
    if (placed) setStatus(`Exported "${draft.name}" to the level Skybox.`);
  }, [confirm, draft, isSkyScene, library, onSave, placeEnvironment, setStatus, world]);

  /**
   * The sky scene saved to `name`. If this Skybox does not point at it yet, link it by saving
   * the Skybox draft. That saves the whole draft, so the status says so.
   */
  const onSceneSaved = useCallback(async (name) => {
    const current = draftRef.current;
    if (!current?.id || current.skySceneLevel !== name) return;
    if (baselineRef.current?.skySceneLevel === name) return;
    try {
      const result = await saveSkyboxDefinition(current.id, current);
      const next = normalizeSkyboxDefinition(result?.definition || current);
      setBaseline(next);
      setDraft(next);
      setStatus(`Linked sky scene "${name}" to this Skybox (the Skybox draft was saved with it).`);
    } catch {
      // saveSkyboxDefinition already reported the failure.
    }
  }, [saveSkyboxDefinition, setStatus]);

  const askSkySceneName = useCallback(async (title, initialValue, confirmLabel = 'OK') => {
    const raw = await prompt('Sky scene name (letters, digits, - and _)', {
      title,
      initialValue: initialValue || '',
      confirmLabel,
    });
    if (raw == null) return null;
    const name = normalizeSkySceneLevel(filterSkySceneLevelInput(raw) || '');
    if (!name) {
      setStatus('Use letters, digits, - and _ only for the sky scene name.');
      return null;
    }
    return name;
  }, [prompt, setStatus]);

  const onCreateSkyScene = useCallback(async () => {
    if (!draft?.id) return;
    if (mode === 'play') {
      setStatus('Stop Play before editing a sky scene.');
      return;
    }
    const suggested = normalizeSkySceneLevel(`${draft.id}-scene`)
      || filterSkySceneLevelInput(draft.name)
      || 'sky-scene';
    const name = await askSkySceneName('Create Sky Scene', suggested, 'Create');
    if (!name) return;
    // Sync draftRef before begin so onSceneSaved can link on first save.
    const next = normalizeSkyboxDefinition({ ...draft, skySceneLevel: name });
    draftRef.current = next;
    setDraft(next);
    await beginSkySceneSession({
      sceneName: name,
      createIfMissing: true,
      onSceneSaved,
    });
  }, [askSkySceneName, beginSkySceneSession, draft, mode, onSceneSaved, setStatus]);

  const onEditSkyScene = useCallback(async () => {
    if (!draft?.skySceneLevel) return;
    if (mode === 'play') {
      setStatus('Stop Play before editing a sky scene.');
      return;
    }
    await beginSkySceneSession({
      sceneName: draft.skySceneLevel,
      createIfMissing: false,
      onSceneSaved,
    });
  }, [beginSkySceneSession, draft, mode, onSceneSaved, setStatus]);

  const onDoneSkyScene = useCallback(async () => {
    // Stay on the look preview after Done. Reopening Sky Works, or choosing
    // another skybox, starts the linked sky scene again.
    skySceneHoldIdRef.current = draftRef.current?.id || selectedAssetId || '';
    await endSkySceneSession();
  }, [endSkySceneSession, selectedAssetId]);

  // A linked sky scene is the editor. Opening Sky Works should show that
  // sky-scene scale and its views before a mesh is dropped.
  useEffect(() => {
    const assetId = draft?.id || '';
    const sceneName = draft?.skySceneLevel || '';
    if (assetId && skySceneHoldIdRef.current && skySceneHoldIdRef.current !== assetId) {
      skySceneHoldIdRef.current = '';
    }
    // Wait for the open level. Starting earlier snapshots nothing, and the
    // startup level load can land after the sky scene.
    if (!world || !assetId || !sceneName || isSkyScene || mode === 'play') return undefined;
    if (skySceneHoldIdRef.current === assetId) return undefined;
    const key = `${assetId}:${sceneName}`;
    if (skySceneAutoKeyRef.current === key) return undefined;
    skySceneAutoKeyRef.current = key;
    void beginSkySceneSession({
      sceneName,
      createIfMissing: false,
      onSceneSaved,
    }).then((skyWorld) => {
      if (skyWorld && unmountedRef.current) {
        void endSkySceneRef.current?.();
        return;
      }
      if (!skyWorld && skySceneAutoKeyRef.current === key) {
        skySceneAutoKeyRef.current = '';
      }
    });
    return undefined;
  }, [
    beginSkySceneSession,
    draft?.id,
    draft?.skySceneLevel,
    isSkyScene,
    mode,
    onSceneSaved,
    world,
  ]);

  const onSaveSkyScene = useCallback(async () => {
    await saveLevel();
    await refreshSkySceneOptions();
  }, [refreshSkySceneOptions, saveLevel]);

  const onSaveSkySceneAs = useCallback(async () => {
    if (!isSkyScene) return;
    if (mode === 'play') {
      setStatus('Stop Play before saving.');
      return;
    }
    const suggested = bareSkySceneName(levelName)
      || draft?.skySceneLevel
      || normalizeSkySceneLevel(draft?.id ? `${draft.id}-scene` : '')
      || 'sky-scene';
    const name = await askSkySceneName('Save Sky Scene As', suggested, 'Save');
    if (!name) return;
    setSaving(true);
    setStatus(`Saving sky scene as ${name}…`);
    try {
      const written = await saveSkySceneAs(name);
      if (!written) return;
      const current = draftRef.current;
      if (current?.id) {
        const next = normalizeSkyboxDefinition({ ...current, skySceneLevel: written });
        draftRef.current = next;
        const result = await saveSkyboxDefinition(next.id, next);
        const linked = normalizeSkyboxDefinition(result?.definition || next);
        setBaseline(linked);
        setDraft(linked);
      }
      await refreshSkySceneOptions();
      setStatus(`Saved sky scene ${written}.`);
    } catch (err) {
      notify?.(err.message || 'Save As failed');
    } finally {
      setSaving(false);
    }
  }, [
    askSkySceneName,
    draft,
    isSkyScene,
    levelName,
    mode,
    notify,
    refreshSkySceneOptions,
    saveSkyboxDefinition,
    saveSkySceneAs,
    setStatus,
  ]);

  const levelSkyboxName = (() => {
    const id = activeSkyboxAssetId(world);
    if (id) return library.find((a) => a.id === id)?.name || id;
    return findSkyboxActor(world) ? '(no asset yet)' : 'none';
  })();

  const lighting = draft?.lighting;

  const onPreviewDragOver = (e) => {
    if (!draft) return;
    if (!dataTransferHasSkyPreviewDrop(e.dataTransfer)) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
    if (!previewDropHover) setPreviewDropHover(true);
  };

  const onPreviewDragLeave = (e) => {
    if (e.currentTarget.contains(e.relatedTarget)) return;
    setPreviewDropHover(false);
  };

  const ensureSkySceneForPlaceableDrop = useCallback(async () => {
    if (isSkyScene) return { ok: true, world: null };
    if (mode === 'play') {
      setStatus('Stop Play before placing into a sky scene.');
      return { ok: false };
    }
    if (!draft?.id) {
      setStatus('Select or create a Skybox before placing into its sky scene.');
      return { ok: false };
    }
    let sceneName = draft.skySceneLevel || '';
    let createIfMissing = false;
    if (!sceneName) {
      const suggested = normalizeSkySceneLevel(`${draft.id}-scene`)
        || filterSkySceneLevelInput(draft.name)
        || 'sky-scene';
      sceneName = await askSkySceneName('Create Sky Scene', suggested, 'Create');
      if (!sceneName) return { ok: false };
      const next = normalizeSkyboxDefinition({ ...draft, skySceneLevel: sceneName });
      draftRef.current = next;
      setDraft(next);
      createIfMissing = true;
    }
    const skyWorld = await beginSkySceneSession({
      sceneName,
      createIfMissing,
      onSceneSaved,
    });
    if (!skyWorld) return { ok: false };
    return { ok: true, world: skyWorld };
  }, [askSkySceneName, beginSkySceneSession, draft, isSkyScene, mode, onSceneSaved, setStatus]);

  const onPreviewDrop = (e) => {
    if (!draft) return;
    if (!dataTransferHasSkyPreviewDrop(e.dataTransfer)) return;
    e.preventDefault();
    setPreviewDropHover(false);

    const look = skyPreviewDropFromDataTransfer(e.dataTransfer, registry);
    if (look) {
      if (look.error) {
        setStatus(look.error);
        return;
      }
      patchDraft(look.patch);
      setStatus(`Preview sky set to ${look.label}`);
      return;
    }

    const placeable = skyPreviewPlaceableFromDataTransfer(e.dataTransfer, registry);
    if (!placeable) return;
    if (placeable.error) {
      setStatus(placeable.error);
      return;
    }

    void (async () => {
      const ensured = await ensureSkySceneForPlaceableDrop();
      if (!ensured.ok) return;
      // Let sky-scene Preview mount + Viewport remount before surface picking.
      await new Promise((resolve) => {
        requestAnimationFrame(() => requestAnimationFrame(resolve));
      });
      const bridge = getSkyScenePreviewBridge();
      const pose = bridge?.resolvePoseFromEvent?.(e)
        || { valid: true, position: { x: 0, y: 50, z: 0 }, rotation: { x: 0, y: 0, z: 0 } };
      if (!pose?.valid || !pose.position) {
        setStatus('Could not find a place surface under the cursor.');
        return;
      }
      const placeWorld = ensured.world || runtimeRef.current?.world || null;
      const poseOpts = {
        ...(placeWorld ? { world: placeWorld } : {}),
        snapY: false,
        rotation: pose.rotation,
      };
      let placed = null;
      if (placeable.assetKind === 'prefab') {
        placed = await placePrefabAsset(placeable.entry, pose.position, poseOpts);
      } else {
        placed = placeMeshAsset(placeable.entry, pose.position, poseOpts);
      }
      bridge?.clearGhost?.();
      if (placed) {
        runtimeRef.current?.resyncWorld?.();
        setStatus(`Placed “${placeable.label}” in the sky scene.`);
      }
    })();
  };

  return (
    <div className="bb-skybox-editor-root" ref={rootRef}>
      <SkyboxToolBar />
      <div className="bb-skybox-editor">
        <div className="bb-skybox-editor__viewport" aria-label="Skybox preview">
          <div
            className={`bb-skybox-editor__stage${previewDropHover ? ' is-drop-target' : ''}`}
            onDragOver={onPreviewDragOver}
            onDragLeave={onPreviewDragLeave}
            onDrop={onPreviewDrop}
          >
            {isSkyScene ? (
              <SkySceneWorkspacePreview definition={draft} />
            ) : draft ? (
              <SkyboxPreviewCanvas definition={draft} />
            ) : (
              <p className="bb-muted bb-skybox-editor__empty">Select or create a Skybox asset.</p>
            )}
          </div>
        </div>

        <aside className="bb-skybox-editor__sidebar" aria-label="Skybox details">
          <CollapsibleGroup showControls={false} storagePrefixes={['skyboxEditor.']}>
            <Collapsible title="Library" storageKey="skyboxEditor.library" defaultOpen>
              <label className="bb-field">
                <span className="bb-field__label">Asset</span>
                <select
                  className="bb-select"
                  value={selectedEntry?.id || ''}
                  onChange={(e) => void onSelect(e.target.value)}
                >
                  {!library.length ? <option value="">No skyboxes</option> : null}
                  {library.map((a) => (
                    <option key={a.id} value={a.id}>{a.name}</option>
                  ))}
                </select>
              </label>
              <div className="bb-skybox-editor__row-actions">
                <button type="button" className="bb-btn" onClick={() => void onCreate()}>New</button>
                <button
                  type="button"
                  className="bb-btn"
                  disabled={!draft?.id}
                  onClick={() => void onDuplicate()}
                >
                  Duplicate
                </button>
                <button
                  type="button"
                  className="bb-btn"
                  disabled={!dirty || saving}
                  onClick={onRevert}
                >
                  Revert
                </button>
                <button
                  type="button"
                  className="bb-btn bb-btn--primary"
                  disabled={(!dirty && !(isSkyScene && levelDirty)) || saving}
                  onClick={() => void onSave()}
                >
                  {saving ? 'Saving…' : 'Save'}
                </button>
                <button
                  type="button"
                  className="bb-btn"
                  disabled={!draft?.id || saving}
                  onClick={() => void onSaveAs()}
                >
                  {SAVE_AS_LABEL}
                </button>
              </div>
              {draft ? (
                <p className="bb-muted">
                  {(dirty || (isSkyScene && levelDirty)) ? 'Unsaved changes' : 'Saved'}
                  {(dirty || (isSkyScene && levelDirty)) ? ' · Ctrl+S' : ''}
                </p>
              ) : null}
            </Collapsible>

            {draft ? (
              <>
                <Collapsible title="Sky" storageKey="skyboxEditor.sky" defaultOpen>
                  <label className="bb-field">
                    <span className="bb-field__label">Name</span>
                    <input
                      className="bb-input"
                      value={draft.name}
                      onChange={(e) => patchDraft({ name: e.target.value })}
                    />
                  </label>
                  <label className="bb-field">
                    <span className="bb-field__label">Sky image</span>
                    <select
                      className="bb-select"
                      value={draft.imageAssetId || ''}
                      onChange={(e) => patchDraft({ imageAssetId: e.target.value || null })}
                    >
                      <option value="">None (flat color)</option>
                      {hdrOptions.map((t) => (
                        <option key={t.id} value={t.id}>{t.name}</option>
                      ))}
                    </select>
                  </label>
                  <label className="bb-field">
                    <span className="bb-field__label">Color</span>
                    <input
                      className="bb-input"
                      type="color"
                      value={draft.backgroundColor}
                      onChange={(e) => patchDraft({ backgroundColor: e.target.value })}
                    />
                  </label>
                  <label className="bb-field">
                    <span className="bb-field__label">Ground color</span>
                    <input
                      className="bb-input"
                      type="color"
                      value={draft.groundColor}
                      onChange={(e) => patchDraft({ groundColor: e.target.value })}
                    />
                  </label>
                  <label className="bb-field">
                    <span className="bb-field__label">Rotation</span>
                    <ScrubNumberInput
                      value={draft.rotation}
                      min={0}
                      max={360}
                      step={1}
                      onChange={(v) => patchDraft({ rotation: Number(v) || 0 })}
                    />
                  </label>
                  <label className="bb-field">
                    <span className="bb-field__label">Exposure</span>
                    <ScrubNumberInput
                      value={draft.exposure}
                      min={SKYBOX_EXPOSURE_MIN}
                      max={SKYBOX_EXPOSURE_MAX}
                      step={0.05}
                      onChange={(v) => patchDraft({ exposure: Number(v) || 1 })}
                    />
                  </label>
                  {/* Sky scene: edited in Level panels via Create / Edit (Part E). */}
                  <label className="bb-field">
                    <span className="bb-field__label">Sky scene level</span>
                    <select
                      className="bb-select"
                      value={draft.skySceneLevel || ''}
                      onFocus={() => { void refreshSkySceneOptions(); }}
                      onChange={(e) => patchDraft({
                        skySceneLevel: e.target.value ? normalizeSkySceneLevel(e.target.value) : null,
                      })}
                      disabled={isSkyScene}
                    >
                      <option value="">None</option>
                      {(skySceneOptions || []).map((name) => (
                        <option key={name} value={name}>{name}</option>
                      ))}
                      {draft.skySceneLevel && skySceneOptions && !skySceneOptions.includes(draft.skySceneLevel) ? (
                        <option value={draft.skySceneLevel}>{draft.skySceneLevel} (unsaved)</option>
                      ) : null}
                      {draft.skySceneLevel && !skySceneOptions ? (
                        <option value={draft.skySceneLevel}>{draft.skySceneLevel}</option>
                      ) : null}
                    </select>
                  </label>
                  <div className="bb-skybox-editor__row-actions">
                    {isSkyScene ? (
                      <>
                        <button
                          type="button"
                          className="bb-btn bb-btn--primary"
                          disabled={!levelDirty || saving}
                          onClick={() => void onSaveSkyScene()}
                        >
                          Save sky scene
                        </button>
                        <button
                          type="button"
                          className="bb-btn"
                          disabled={saving || mode === 'play'}
                          onClick={() => void onSaveSkySceneAs()}
                        >
                          Save As…
                        </button>
                        <button type="button" className="bb-btn" onClick={() => void onDoneSkyScene()}>
                          Done editing
                        </button>
                      </>
                    ) : draft.skySceneLevel ? (
                      <button
                        type="button"
                        className="bb-btn"
                        disabled={mode === 'play'}
                        onClick={() => void onEditSkyScene()}
                      >
                        Edit sky scene
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="bb-btn"
                        disabled={!draft || mode === 'play'}
                        onClick={() => void onCreateSkyScene()}
                      >
                        Create sky scene
                      </button>
                    )}
                  </div>
                  {isSkyScene ? (
                    <p className="bb-muted" style={{ marginTop: 6 }}>
                      Editing in the Level Viewport, Outliner, and Details. Save, Save As…, Ctrl+S, or Library Save.
                    </p>
                  ) : null}
                  <label className="bb-field">
                    <span className="bb-field__label">Sky parallax</span>
                    <ScrubNumberInput
                      value={draft.parallaxScale}
                      min={SKYBOX_PARALLAX_MIN}
                      max={SKYBOX_PARALLAX_MAX}
                      step={0.05}
                      onChange={(v) => patchDraft({ parallaxScale: Number(v) || 0 })}
                    />
                  </label>
                  <label className="bb-field bb-field--check">
                    <input
                      type="checkbox"
                      checked={Boolean(draft.skySceneUseLighting)}
                      onChange={(e) => patchDraft({ skySceneUseLighting: e.target.checked })}
                    />
                    <span>Use Skybox lighting for the sky scene</span>
                  </label>
                </Collapsible>

                <SkyCropSection onCropped={(asset) => patchDraft({ imageAssetId: asset.id })} />
                <ConvertSkyHdrSection onConverted={(asset) => patchDraft({ imageAssetId: asset.id })} />
                <DownloadSkySection onDownloaded={(asset) => patchDraft({ imageAssetId: asset.id })} />
                <GenerateSkySection onGenerated={(asset) => patchDraft({ imageAssetId: asset.id })} />

                <Collapsible title="Lights" storageKey="skyboxEditor.lights" defaultOpen>
                  <label className="bb-field">
                    <span className="bb-field__label">Key color</span>
                    <input
                      className="bb-input"
                      type="color"
                      value={lighting.keyColor}
                      onChange={(e) => patchLighting({ keyColor: e.target.value })}
                    />
                  </label>
                  <label className="bb-field">
                    <span className="bb-field__label">Key intensity</span>
                    <ScrubNumberInput
                      value={lighting.keyIntensity}
                      min={0}
                      max={SKYBOX_INTENSITY_MAX}
                      step={0.05}
                      onChange={(v) => patchLighting({ keyIntensity: Number(v) || 0 })}
                    />
                  </label>
                  <div className="bb-field">
                    <span className="bb-field__label">Key from</span>
                    <div className="bb-skybox-editor__triple">
                      {KEY_AXES.map((axis, i) => (
                        <ScrubNumberInput
                          key={axis}
                          value={lighting.keyDirection[i]}
                          min={-10}
                          max={10}
                          step={0.05}
                          onChange={(v) => {
                            const keyDirection = [...lighting.keyDirection];
                            keyDirection[i] = Number(v) || 0;
                            patchLighting({ keyDirection });
                          }}
                        />
                      ))}
                    </div>
                  </div>
                  <label className="bb-field">
                    <span className="bb-field__label">Fill</span>
                    <ScrubNumberInput
                      value={lighting.fillIntensity}
                      min={0}
                      max={SKYBOX_INTENSITY_MAX}
                      step={0.05}
                      onChange={(v) => patchLighting({ fillIntensity: Number(v) || 0 })}
                    />
                  </label>
                  <label className="bb-field">
                    <span className="bb-field__label">Rim</span>
                    <ScrubNumberInput
                      value={lighting.rimIntensity}
                      min={0}
                      max={SKYBOX_INTENSITY_MAX}
                      step={0.05}
                      onChange={(v) => patchLighting({ rimIntensity: Number(v) || 0 })}
                    />
                  </label>
                  <label className="bb-field">
                    <span className="bb-field__label">Ambient color</span>
                    <input
                      className="bb-input"
                      type="color"
                      value={lighting.ambientColor}
                      onChange={(e) => patchLighting({ ambientColor: e.target.value })}
                    />
                  </label>
                  <label className="bb-field">
                    <span className="bb-field__label">Ambient</span>
                    <ScrubNumberInput
                      value={lighting.ambientIntensity}
                      min={0}
                      max={SKYBOX_INTENSITY_MAX}
                      step={0.05}
                      onChange={(v) => patchLighting({ ambientIntensity: Number(v) || 0 })}
                    />
                  </label>
                </Collapsible>

                <Collapsible title="Level" storageKey="skyboxEditor.level" defaultOpen>
                  <dl className="bb-asset-preview__fields">
                    <div><dt>Level Skybox</dt><dd>{levelSkyboxName}</dd></div>
                  </dl>
                  <div className="bb-skybox-editor__row-actions">
                    <button
                      type="button"
                      className="bb-btn"
                      disabled={!world || mode === 'play' || saving || isSkyScene}
                      onClick={() => void onExportToLevel()}
                    >
                      Export to level
                    </button>
                  </div>
                </Collapsible>
              </>
            ) : null}
          </CollapsibleGroup>
        </aside>
      </div>
    </div>
  );
}
