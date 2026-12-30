import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ASSET_KINDS,
  findAsset,
  isSkyImageAsset,
  listByKind,
} from '../../assets/AssetRegistry.js';
import {
  SKYBOX_EXPOSURE_MAX,
  SKYBOX_EXPOSURE_MIN,
  SKYBOX_INTENSITY_MAX,
  SKYBOX_PARALLAX_MAX,
  SKYBOX_PARALLAX_MIN,
  isSkyboxDraftDirty,
  normalizeSkyboxDefinition,
  ownedSkySceneLevel,
  skyboxDefinitionForDuplicate,
  skyboxFromRegistryEntry,
} from '../../skybox/SkyboxDefinition.js';
import { SAVE_AS_LABEL, promptSaveAsName, saveAsPayload } from '../saveAs.js';
import { Collapsible, CollapsibleGroup, CollapsibleGroupToolbar } from '../../ui/Collapsible.jsx';
import { InspectorSearchBody } from '../../ui/InspectorSearchBody.jsx';
import { helpProps } from '../../ui/hoverHelp/helpProps.js';
import { EditorIdentityBar } from '../layout/EditorIdentityBar.jsx';
import { EditorActionBar } from '../layout/EditorActionBar.jsx';
import { useDraftUndo } from '../useDraftUndo.js';
import { useDraftUndoHotkey } from '../useDraftUndoHotkey.js';
import {
  IconCancel,
  IconCopy,
  IconDelete,
  IconPlus,
  IconRedo,
  IconSave,
  IconSaveAs,
  IconSky,
  IconUndo,
} from '../../ui/icons.jsx';
import { ScrubNumberInput } from '../../ui/ScrubNumberInput.jsx';
import { DraftSliderField } from '../details/draftSliderField.jsx';
import { useEditorDialogs } from '../../ui/dialogs/EditorDialogContext.jsx';
import { useAssetBrowser } from '../assets/AssetBrowserContext.jsx';
import { AssetSelect } from '../assets/AssetSelect.jsx';
import { SkyImageField } from './SkyImageBeforeConversion.jsx';
import { SkyCloudFields } from './SkyCloudFields.jsx';
import { useAssetReferences } from '../assets/useAssetReferences.js';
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
import { OWNED_MAP_FALLBACK_POSE, placeOwnedMapDrop } from '../ownedMap/ownedMapPlacement.js';
import { OwnedMapHierarchyPanel } from '../ownedMap/OwnedMapHierarchyPanel.jsx';
import { useOwnedMapHotkeys } from '../ownedMap/useOwnedMapHotkeys.js';
import {
  getSkyboxEditorAssetId,
  setSkyboxEditorAssetId,
  subscribeSkyboxEditorAsset,
} from './skyboxEditorSession.js';
import { nextSkyWorksSceneFollow, pickSceneSkyboxAssetId } from './useOpenSkyboxEditor.js';
import { registerSaveAllModule } from '../saveAllRegistry.js';
import { useDraftSaveHotkey } from '../useDraftSaveHotkey.js';
import { useAssetCloseGuard } from '../useAssetCloseGuard.js';
import { allowAssetChange } from '../persistence/assetCloseGuard.js';
import { useAdoptExternalAssetName } from '../assets/useAdoptExternalAssetName.js';
import { OwnedMapInspector } from '../ownedMap/OwnedMapInspector.jsx';
import { useSkyWorksOwnedMap } from './useSkyWorksOwnedMap.js';

const KEY_AXES = ['X', 'Y', 'Z'];

/**
 * Skybox Editor body: preview left, details right (dock float or host).
 * Sky scene mesh editing uses this Skybox's owned map inside Sky Works.
 */
export function SkyboxWorkspace({ api = null } = {}) {
  const {
    registry,
    selectAsset,
    createNewSkybox,
    duplicateSkybox,
    removeSkybox,
    saveSkyboxDefinition,
    getPrefabDefinition,
    setStatus,
    notify,
  } = useAssetBrowser();
  const { confirmDelete } = useAssetReferences();
  const {
    world,
    mode,
    placeEnvironment,
    levelName,
  } = useEditor();
  const { confirm, prompt } = useEditorDialogs();
  const { setWorkspaceLeaveGuard } = useLayout();
  const rootRef = useRef(null);
  const [sessionId, setSessionId] = useState(getSkyboxEditorAssetId);
  const [baseline, setBaseline] = useState(null);
  const [draft, setDraft] = useState(null);
  const [saving, setSaving] = useState(false);
  const [previewDropHover, setPreviewDropHover] = useState(false);

  // Set while a sky scene is open; the map belongs to one skybox, so it closes when the skybox changes.
  const closeMapRef = useRef(null);
  const openDraftIdRef = useRef(null);
  useEffect(() => subscribeSkyboxEditorAsset((id) => {
    if (id !== openDraftIdRef.current) closeMapRef.current?.();
    setSessionId(id);
  }), []);

  const selectedAssetId = sessionId || (world ? pickSceneSkyboxAssetId(registry, world) : null);
  const followedLevelRef = useRef(null);

  const dirty = isSkyboxDraftDirty(baseline, draft);
  const registryRef = useRef(registry);
  const dirtyRef = useRef(dirty);
  const draftRef = useRef(draft);
  const baselineRef = useRef(baseline);
  const saveRef = useRef(null);
  const history = useDraftUndo();
  const clearHistory = history.clear;
  useEffect(() => {
    registryRef.current = registry;
    dirtyRef.current = dirty;
  }, [registry, dirty]);
  useEffect(() => {
    draftRef.current = draft;
    baselineRef.current = baseline;
  }, [draft, baseline]);

  const skyMap = useSkyWorksOwnedMap({
    draft,
    mode,
    setStatus,
  });
  const skyViewportApiRef = useRef(null);
  const mapEditing = skyMap.editing;
  const mapVisible = skyMap.mapVisible;
  const mapEditingRef = useRef(mapEditing);
  const mapDirty = skyMap.dirty;
  const closeOwnedMap = skyMap.closeOwnedMap;
  const mapDirtyRef = useRef(mapDirty);
  useEffect(() => {
    mapDirtyRef.current = mapDirty;
  }, [mapDirty]);
  useEffect(() => {
    mapEditingRef.current = mapEditing;
  }, [mapEditing]);
  useEffect(() => {
    closeMapRef.current = mapVisible ? closeOwnedMap : null;
    openDraftIdRef.current = draft?.id || null;
  }, [mapVisible, closeOwnedMap, draft?.id]);

  useEffect(() => {
    if (!mapVisible) return undefined;
    setWorkspaceLeaveGuard?.(async () => {
      closeOwnedMap();
      return true;
    });
    return () => setWorkspaceLeaveGuard?.(null);
  }, [mapVisible, setWorkspaceLeaveGuard, closeOwnedMap]);

  const library = useMemo(
    () => listByKind(registry, ASSET_KINDS.skybox),
    [registry],
  );
  const hdrOptions = useMemo(
    () => listByKind(registry, ASSET_KINDS.texture).filter(isSkyImageAsset),
    [registry],
  );
  const textureOptions = useMemo(
    () => listByKind(registry, ASSET_KINDS.texture),
    [registry],
  );

  const selectedEntry = library.find((a) => a.id === selectedAssetId) || null;
  const savedStamp = selectedEntry?.updatedAt ?? null;

  const tabName = draft?.name || null;
  useEffect(() => {
    if (api && tabName) api.setTitle?.(tabName);
  }, [api, tabName]);

  useEffect(() => {
    const sceneSkyId = world ? pickSceneSkyboxAssetId(registry, world) : null;
    const next = nextSkyWorksSceneFollow({
      worldReady: Boolean(world),
      levelName,
      sceneSkyId,
      followedLevel: followedLevelRef.current,
      sessionId,
      dirty: dirty || mapDirty,
    });
    followedLevelRef.current = next.followedLevel;
    if (next.applyId) {
      setSkyboxEditorAssetId(next.applyId, { force: true });
      selectAsset?.(next.applyId);
    }
  }, [world, registry, levelName, sessionId, dirty, mapDirty, selectAsset]);

  useEffect(() => {
    // The level is still loading: do not lock the first library sky yet.
    if (!world) return;
    // Forced: there is either no open skybox yet, or the open one no longer exists.
    if (!selectedEntry && library[0]) {
      setSkyboxEditorAssetId(library[0].id, { force: true });
      selectAsset?.(library[0].id);
    } else if (!sessionId && selectedEntry) {
      setSkyboxEditorAssetId(selectedEntry.id, { force: true });
    }
  }, [world, selectedEntry, library, selectAsset, sessionId]);

  const loadedIdRef = useRef(null);
  useEffect(() => {
    const entry = selectedAssetId ? findAsset(registryRef.current, selectedAssetId) : null;
    const def = entry?.kind === ASSET_KINDS.skybox ? skyboxFromRegistryEntry(entry) : null;
    const sameSkybox = loadedIdRef.current === selectedAssetId;
    loadedIdRef.current = selectedAssetId;
    setBaseline(def);
    if (!(sameSkybox && dirtyRef.current)) {
      clearHistory();
      draftRef.current = def;
    }
    setDraft((prev) => (sameSkybox && dirtyRef.current && prev ? prev : def));
  }, [selectedAssetId, savedStamp, clearHistory]);

  const writeDraft = useCallback((next) => {
    draftRef.current = next;
    setDraft(next);
  }, []);
  useAdoptExternalAssetName(selectedAssetId, dirty || mapDirty, (name) => {
    setBaseline((prev) => (prev ? { ...prev, name } : prev));
    writeDraft(draftRef.current ? { ...draftRef.current, name } : draftRef.current);
  });

  const patchDraft = useCallback((partial) => {
    const prev = draftRef.current;
    if (!prev) return;
    history.push(prev);
    writeDraft(normalizeSkyboxDefinition({ ...prev, ...partial }));
  }, [history, writeDraft]);

  const patchLighting = useCallback((partial) => {
    const prev = draftRef.current;
    if (!prev) return;
    history.push(prev);
    writeDraft(normalizeSkyboxDefinition({ ...prev, lighting: { ...prev.lighting, ...partial } }));
  }, [history, writeDraft]);

  const onSelect = useCallback(async (id) => {
    if (id === selectedAssetId) return;
    if (!(await setSkyboxEditorAssetId(id || null))) return;
    selectAsset?.(id || null);
  }, [selectAsset, selectedAssetId]);

  const onCreate = useCallback(async () => {
    if (!(await allowAssetChange('skyboxEditor'))) return;
    const result = await createNewSkybox({ name: 'New Skybox' });
    if (result?.asset?.id) setSkyboxEditorAssetId(result.asset.id, { force: true });
  }, [createNewSkybox]);

  const onDuplicate = useCallback(async () => {
    if (!draft?.id) return;
    if (!(await allowAssetChange('skyboxEditor'))) return;
    const result = await duplicateSkybox(draft.id);
    if (result?.asset?.id) setSkyboxEditorAssetId(result.asset.id, { force: true });
  }, [draft, duplicateSkybox]);

  const onDelete = useCallback(async () => {
    if (!draft?.id) return;
    const ok = await confirmDelete([draft.id], {
      title: 'Delete Skybox',
      message: `Delete skybox “${draft.name}”?`,
      tone: 'danger',
    });
    if (!ok) return;
    skyMap.closeOwnedMap();
    await removeSkybox(draft.id);
    setSkyboxEditorAssetId(null, { force: true });
  }, [confirmDelete, draft, removeSkybox, skyMap]);

  const onSave = useCallback(async () => {
    // While editing a sky scene, Library Save also writes the sky-scene level (meshes).
    // Otherwise placing a box only dirties the level and the draft Save stays greyed out.
    const needSkyLevel = mapEditing && mapDirty;
    const needDraft = Boolean(draft?.id && dirtyRef.current);
    if (!needSkyLevel && !needDraft) return;
    if (needSkyLevel && mode === 'play') {
      setStatus('Stop Play before saving.');
      throw new Error('Stop Play before saving.');
    }
    setSaving(true);
    setStatus(needSkyLevel ? 'Saving sky scene…' : 'Saving skybox…');
    try {
      if (needSkyLevel) {
        const written = await skyMap.saveOwnedMap();
        if (!written) throw new Error('Could not save the sky scene');
      }
      if (draftRef.current?.id && dirtyRef.current) {
        const current = draftRef.current;
        const result = await saveSkyboxDefinition(current.id, current);
        const next = normalizeSkyboxDefinition(result?.definition || current);
        setBaseline(next);
        writeDraft(next);
        history.clear();
        setStatus(`Saved skybox ${next.name}.`);
      }
    } catch (err) {
      notify?.(err.message || 'Save failed');
      throw err;
    } finally {
      setSaving(false);
    }
  }, [draft, history, mapDirty, mapEditing, mode, notify, saveSkyboxDefinition, setStatus, skyMap, writeDraft]);

  // The draft, unsaved edits included, becomes a new skybox; the open one stays as last saved.
  // A sky scene being edited is written first so the copy links the meshes on disk.
  const onSaveAs = useCallback(async () => {
    const current = draftRef.current;
    if (!current?.id) return;
    const needSkyLevel = mapEditing && mapDirty;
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
        const written = await skyMap.saveOwnedMap();
        if (!written) throw new Error('Could not save the sky scene');
      }
      const result = await createNewSkybox({
        ...saveAsPayload(skyboxDefinitionForDuplicate(current), name),
        copySkySceneFrom: current.id,
      });
      // The unsaved edits are in the copy, so there is nothing to ask about.
      if (result?.asset?.id) setSkyboxEditorAssetId(result.asset.id, { force: true });
    } catch (err) {
      notify?.(err.message || 'Save As failed');
    } finally {
      setSaving(false);
    }
  }, [createNewSkybox, mapDirty, mapEditing, mode, notify, prompt, setStatus, skyMap]);

  useEffect(() => {
    saveRef.current = onSave;
  });

  useEffect(() => registerSaveAllModule({
    id: 'skybox-draft',
    label: 'Skybox',
    isDirty: () => dirtyRef.current || mapDirtyRef.current,
    save: async () => {
      await saveRef.current?.();
    },
  }), []);
  useAssetCloseGuard('skyboxEditor', {
    label: 'Skybox',
    dirty: dirty || mapDirty,
    save: () => saveRef.current?.(),
    discard: () => {
      closeMapRef.current?.();
      if (baselineRef.current) writeDraft(baselineRef.current);
      history.clear();
      dirtyRef.current = false;
    },
  });

  useDraftSaveHotkey({
    rootRef,
    // Include sky-scene level dirt so Ctrl+S from this panel saves placed meshes too.
    dirty: dirty || mapDirty,
    saving,
    save: onSave,
    enabled: true,
  });

  const onRevert = useCallback(() => {
    if (baseline) writeDraft(normalizeSkyboxDefinition(baseline));
    history.clear();
  }, [baseline, history, writeDraft]);

  const onUndo = useCallback(() => {
    if (mapEditing && skyMap.canUndo) {
      skyMap.session.undo();
      return;
    }
    const prev = history.undo(draftRef.current);
    if (prev) writeDraft(normalizeSkyboxDefinition(prev));
  }, [history, mapEditing, skyMap, writeDraft]);

  const onRedo = useCallback(() => {
    if (mapEditing && skyMap.canRedo) {
      skyMap.session.redo();
      return;
    }
    const next = history.redo(draftRef.current);
    if (next) writeDraft(normalizeSkyboxDefinition(next));
  }, [history, mapEditing, skyMap, writeDraft]);

  const draftGesture = {
    onBegin: () => history.beginGesture(draftRef.current),
    onCommit: () => history.commitGesture(draftRef.current),
    onCancel: () => {
      const before = history.cancelGesture();
      if (before) writeDraft(before);
    },
  };

  /**
   * Sets this skybox on the level's one Skybox actor. Saves the draft first, and asks before
   * replacing a different skybox already on the level. Placement goes through placeEnvironment,
   * the same undoable path as the creation toolbar and drag-and-drop.
   */
  const onExportToLevel = useCallback(async () => {
    if (!draft?.id || !world) return;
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
  }, [confirm, draft, library, onSave, placeEnvironment, setStatus, world]);

  const linkOwnedSkyScene = useCallback(async () => {
    const current = draftRef.current;
    const owned = ownedSkySceneLevel(current?.id);
    if (!current?.id || !owned) return null;
    if (current.skySceneLevel === owned && baselineRef.current?.skySceneLevel === owned) return owned;
    const next = normalizeSkyboxDefinition({ ...current, skySceneLevel: owned });
    draftRef.current = next;
    setDraft(next);
    const result = await saveSkyboxDefinition(next.id, next);
    const linked = normalizeSkyboxDefinition(result?.definition || next);
    setBaseline(linked);
    setDraft(linked);
    return owned;
  }, [saveSkyboxDefinition]);

  const onCreateSkyScene = useCallback(async () => {
    if (!draft?.id) return;
    if (mode === 'play') {
      setStatus('Stop Play before editing a sky scene.');
      return;
    }
    await linkOwnedSkyScene();
    await skyMap.openOwnedMap({ createIfMissing: true });
  }, [draft?.id, linkOwnedSkyScene, mode, setStatus, skyMap]);

  const onEditSkyScene = useCallback(async () => {
    if (!draft?.id) return;
    if (mode === 'play') {
      setStatus('Stop Play before editing a sky scene.');
      return;
    }
    await skyMap.openOwnedMap({ createIfMissing: Boolean(draft.skySceneLevel) });
  }, [draft, mode, setStatus, skyMap]);

  const onDoneSkyScene = useCallback(async () => {
    if (mapDirtyRef.current && !(await confirm(
      'The sky scene has unsaved changes. Stop editing and discard them?',
      { title: 'Unsaved sky scene', confirmLabel: 'Discard', cancelLabel: 'Keep editing', tone: 'warning' },
    ))) return;
    closeOwnedMap();
  }, [confirm, closeOwnedMap]);

  useDraftUndoHotkey({ rootRef, undo: onUndo, redo: onRedo });

  useOwnedMapHotkeys({ rootRef, session: skyMap.session, enabled: mapEditing });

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
    if (mapEditing) return { ok: true, world: skyMap.world };
    if (mode === 'play') {
      setStatus('Stop Play before placing into a sky scene.');
      return { ok: false };
    }
    if (!draft?.id) {
      setStatus('Select or create a Skybox before placing into its sky scene.');
      return { ok: false };
    }
    if (mapVisible) {
      const nextFrame = () => new Promise((resolve) => requestAnimationFrame(resolve));
      for (let i = 0; i < 60 && !mapEditingRef.current; i += 1) await nextFrame();
      if (!mapEditingRef.current) {
        setStatus('The sky scene is still loading.');
        return { ok: false };
      }
      return { ok: true, world: skyMap.session.world };
    }
    await linkOwnedSkyScene();
    const skyWorld = await skyMap.openOwnedMap({ createIfMissing: true });
    if (!skyWorld) return { ok: false };
    return { ok: true, world: skyWorld };
  }, [draft?.id, linkOwnedSkyScene, mapEditing, mapVisible, mode, setStatus, skyMap]);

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
      // Let the sky-scene viewport mount before surface picking.
      const nextFrame = () => new Promise((resolve) => requestAnimationFrame(resolve));
      await nextFrame();
      for (let i = 0; i < 30 && !skyViewportApiRef.current; i += 1) await nextFrame();
      await nextFrame();
      const pose = skyViewportApiRef.current?.resolvePoseFromEvent(e) || {
        ...OWNED_MAP_FALLBACK_POSE,
        position: { ...OWNED_MAP_FALLBACK_POSE.position },
        rotation: { ...OWNED_MAP_FALLBACK_POSE.rotation },
      };
      if (!pose?.valid || !pose.position) {
        setStatus('Could not find a place surface under the cursor.');
        return;
      }
      const { placed } = await placeOwnedMapDrop({
        session: skyMap.session,
        drop: placeable,
        pose,
        getPrefabDefinition,
      });
      if (placed) setStatus(`Placed “${placeable.label}” in the sky scene.`);
    })().catch((err) => setStatus(err.message || 'Could not place in the sky scene.'));
  };

  return (
    <div className="bb-skybox-editor-root" ref={rootRef} tabIndex={-1}>
      <SkyboxToolBar />
      <div className="bb-skybox-editor">
        {mapVisible ? (
          <aside className="bb-owned-map-hierarchy-pane" aria-label="Sky scene hierarchy">
            <OwnedMapHierarchyPanel
              collapseKey="skyWorks.hierarchy"
              rootLabel="sky scene"
              session={skyMap.session}
              world={skyMap.world}
              selectedActorIds={skyMap.selectedActorIds}
              disabled={!mapEditing}
            />
          </aside>
        ) : null}
        <div className="bb-skybox-editor__viewport" aria-label="Skybox preview">
          <div
            className={`bb-skybox-editor__stage${previewDropHover ? ' is-drop-target' : ''}`}
            onDragOver={onPreviewDragOver}
            onDragLeave={onPreviewDragLeave}
            onDrop={onPreviewDrop}
          >
            {mapVisible ? (
              <SkySceneWorkspacePreview
                definition={draft}
                session={skyMap.session}
                world={skyMap.world}
                revision={skyMap.revision}
                selectedActorIds={skyMap.selectedActorIds}
                apiRef={skyViewportApiRef}
              />
            ) : draft ? (
              <SkyboxPreviewCanvas definition={draft} />
            ) : (
              <p className="bb-muted bb-skybox-editor__empty">Select or create a Skybox asset.</p>
            )}
          </div>
        </div>

        <aside className="bb-skybox-editor__sidebar" aria-label="Skybox details">
          <EditorIdentityBar editorId="skyboxEditor" />
          <InspectorSearchBody
            helpId="skyboxEditor.inspectorSearch"
            placeholder="Search inspector"
            ariaLabel="Search inspector"
          >
          <CollapsibleGroup showControls={false} storagePrefixes={['skyboxEditor.']}>
            <div className="bb-skybox-editor__sidebar-toolbar">
              <EditorActionBar
                label="Sky Works actions"
                groups={[
                  {
                    label: 'Sky draft',
                    actions: [
                      {
                        label: 'Save',
                        title: saving ? 'Saving…' : 'Save',
                        primary: true,
                        large: true,
                        disabled: (!dirty && !mapDirty) || saving,
                        onClick: () => { void onSave(); },
                        icon: <IconSave width={20} height={20} />,
                      },
                      {
                        label: SAVE_AS_LABEL,
                        large: true,
                        disabled: !draft?.id || saving,
                        onClick: () => { void onSaveAs(); },
                        icon: <IconSaveAs width={20} height={20} />,
                      },
                      {
                        label: 'Undo',
                        large: true,
                        disabled: saving || !(history.canUndo || skyMap.canUndo),
                        onClick: onUndo,
                        icon: <IconUndo width={20} height={20} />,
                      },
                      {
                        label: 'Redo',
                        large: true,
                        disabled: saving || !(history.canRedo || skyMap.canRedo),
                        onClick: onRedo,
                        icon: <IconRedo width={20} height={20} />,
                      },
                      {
                        label: 'Revert',
                        disabled: !dirty || saving,
                        onClick: onRevert,
                        icon: <IconCancel />,
                      },
                    ],
                  },
                  {
                    label: 'Create sky',
                    actions: [
                      {
                        label: 'New',
                        disabled: saving,
                        onClick: () => { void onCreate(); },
                        icon: <IconPlus />,
                      },
                      {
                        label: 'Duplicate',
                        disabled: !draft?.id || saving,
                        onClick: () => { void onDuplicate(); },
                        icon: <IconCopy />,
                      },
                      {
                        label: 'Delete',
                        disabled: !draft?.id || saving,
                        onClick: () => { void onDelete(); },
                        icon: <IconDelete />,
                      },
                    ],
                  },
                  {
                    label: 'Sky scene',
                    actions: mapEditing ? [
                      {
                        label: 'Done editing',
                        onClick: () => onDoneSkyScene(),
                        icon: <IconCancel />,
                      },
                    ] : draft?.skySceneLevel ? [
                      {
                        label: 'Edit sky scene',
                        disabled: mode === 'play',
                        onClick: () => { void onEditSkyScene(); },
                        icon: <IconSky />,
                      },
                    ] : [
                      {
                        label: 'Create sky scene',
                        disabled: !draft || mode === 'play',
                        onClick: () => { void onCreateSkyScene(); },
                        icon: <IconSky />,
                      },
                    ],
                  },
                ]}
              />
              <CollapsibleGroupToolbar
                mode="collapse"
                className="bb-collapse-group__actions bb-skybox-editor__collapse-actions"
                collapseHelpProps={helpProps('details.collapseAll')}
              />
            </div>
            <Collapsible title="Library" storageKey="skyboxEditor.library" defaultOpen>
              <label className="bb-field">
                <span className="bb-field__label">Asset</span>
                <AssetSelect
                  value={selectedEntry?.id || ''}
                  assets={library}
                  leading={!library.length ? [{ value: '', label: 'No skyboxes' }] : []}
                  onChange={(id) => void onSelect(id)}
                />
              </label>
              {draft ? (
                <p className="bb-muted">
                  {(dirty || mapDirty) ? 'Unsaved changes' : 'Saved'}
                  {(dirty || mapDirty) ? ' · Ctrl+S' : ''}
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
                      // One undo step per visit to the field, not one per character.
                      onChange={(e) => {
                        draftGesture.onBegin();
                        patchDraft({ name: e.target.value });
                      }}
                      onBlur={draftGesture.onCommit}
                      onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }}
                    />
                  </label>
                  <SkyImageField
                    value={draft.imageAssetId || ''}
                    assets={hdrOptions}
                    registry={registry}
                    onChange={(id) => patchDraft({ imageAssetId: id || null })}
                  />
                  <SkyCloudFields
                    draft={draft}
                    assets={textureOptions}
                    registry={registry}
                    draftGesture={draftGesture}
                    onPatch={patchDraft}
                    setStatus={setStatus}
                    notify={notify}
                  />
                  <label className="bb-field">
                    <span className="bb-field__label">Color</span>
                    <input
                      className="bb-input"
                      type="color"
                      value={draft.backgroundColor}
                      onPointerDown={() => history.beginGesture(draftRef.current)}
                      onChange={(e) => patchDraft({ backgroundColor: e.target.value })}
                      onBlur={() => history.commitGesture(draftRef.current)}
                    />
                  </label>
                  <label className="bb-field">
                    <span className="bb-field__label">Ground color</span>
                    <input
                      className="bb-input"
                      type="color"
                      value={draft.groundColor}
                      onPointerDown={() => history.beginGesture(draftRef.current)}
                      onChange={(e) => patchDraft({ groundColor: e.target.value })}
                      onBlur={() => history.commitGesture(draftRef.current)}
                    />
                  </label>
                  <DraftSliderField
                    label="Rotation"
                    fieldKey="skybox.rotation"
                    value={draft.rotation}
                    min={0}
                    max={360}
                    step={1}
                    onChange={(v) => patchDraft({ rotation: Number(v) || 0 })}
                    {...draftGesture}
                  />
                  <DraftSliderField
                    label="Exposure"
                    fieldKey="skybox.exposure"
                    value={draft.exposure}
                    min={SKYBOX_EXPOSURE_MIN}
                    max={SKYBOX_EXPOSURE_MAX}
                    step={0.05}
                    onChange={(v) => patchDraft({ exposure: Number(v) || 1 })}
                    {...draftGesture}
                  />
                  {draft.skySceneLevel ? (
                    <p className="bb-muted">Owned sky map: {ownedSkySceneLevel(draft.id) || draft.skySceneLevel}</p>
                  ) : null}
                  {mapEditing ? (
                    <p className="bb-muted" style={{ marginTop: 6 }}>
                      Editing this Skybox map here. The Level editor stays on the open game map.
                    </p>
                  ) : null}
                  <DraftSliderField
                    label="Sky parallax"
                    fieldKey="skybox.parallax"
                    value={draft.parallaxScale}
                    min={SKYBOX_PARALLAX_MIN}
                    max={SKYBOX_PARALLAX_MAX}
                    step={0.05}
                    onChange={(v) => patchDraft({ parallaxScale: Number(v) || 0 })}
                    {...draftGesture}
                  />
                  <label className="bb-field bb-field--check">
                    <input
                      type="checkbox"
                      checked={Boolean(draft.skySceneUseLighting)}
                      onChange={(e) => patchDraft({ skySceneUseLighting: e.target.checked })}
                    />
                    <span>Use Skybox lighting for the sky scene</span>
                  </label>
                </Collapsible>

                {mapEditing && skyMap.selectedActorIds?.[0] ? (
                  <Collapsible title="Transform" storageKey="skyboxEditor.transform" defaultOpen>
                    <OwnedMapInspector
                      session={skyMap.session}
                      world={skyMap.world}
                      selectedActorIds={skyMap.selectedActorIds}
                      showActorList={false}
                    />
                  </Collapsible>
                ) : null}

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
                      onPointerDown={() => history.beginGesture(draftRef.current)}
                      onChange={(e) => patchLighting({ keyColor: e.target.value })}
                      onBlur={() => history.commitGesture(draftRef.current)}
                    />
                  </label>
                  <DraftSliderField
                    label="Key intensity"
                    fieldKey="skybox.keyIntensity"
                    value={lighting.keyIntensity}
                    min={0}
                    max={SKYBOX_INTENSITY_MAX}
                    step={0.05}
                    onChange={(v) => patchLighting({ keyIntensity: Number(v) || 0 })}
                    {...draftGesture}
                  />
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
                          onGestureStart={() => history.beginGesture(draftRef.current)}
                          onChange={(v) => {
                            const keyDirection = [...lighting.keyDirection];
                            keyDirection[i] = Number(v) || 0;
                            patchLighting({ keyDirection });
                          }}
                          onCommit={() => history.commitGesture(draftRef.current)}
                        />
                      ))}
                    </div>
                  </div>
                  <DraftSliderField
                    label="Fill"
                    fieldKey="skybox.fillIntensity"
                    value={lighting.fillIntensity}
                    min={0}
                    max={SKYBOX_INTENSITY_MAX}
                    step={0.05}
                    onChange={(v) => patchLighting({ fillIntensity: Number(v) || 0 })}
                    {...draftGesture}
                  />
                  <DraftSliderField
                    label="Rim"
                    fieldKey="skybox.rimIntensity"
                    value={lighting.rimIntensity}
                    min={0}
                    max={SKYBOX_INTENSITY_MAX}
                    step={0.05}
                    onChange={(v) => patchLighting({ rimIntensity: Number(v) || 0 })}
                    {...draftGesture}
                  />
                  <label className="bb-field">
                    <span className="bb-field__label">Ambient color</span>
                    <input
                      className="bb-input"
                      type="color"
                      value={lighting.ambientColor}
                      onPointerDown={() => history.beginGesture(draftRef.current)}
                      onChange={(e) => patchLighting({ ambientColor: e.target.value })}
                      onBlur={() => history.commitGesture(draftRef.current)}
                    />
                  </label>
                  <DraftSliderField
                    label="Ambient"
                    fieldKey="skybox.ambientIntensity"
                    value={lighting.ambientIntensity}
                    min={0}
                    max={SKYBOX_INTENSITY_MAX}
                    step={0.05}
                    onChange={(v) => patchLighting({ ambientIntensity: Number(v) || 0 })}
                    {...draftGesture}
                  />
                </Collapsible>

                <Collapsible title="Level" storageKey="skyboxEditor.level" defaultOpen>
                  <dl className="bb-asset-preview__fields">
                    <div><dt>Level Skybox</dt><dd>{levelSkyboxName}</dd></div>
                  </dl>
                  <div className="bb-skybox-editor__row-actions">
                    <button
                      type="button"
                      className="bb-btn"
                      disabled={!world || mode === 'play' || saving}
                      onClick={() => void onExportToLevel()}
                    >
                      Export to level
                    </button>
                  </div>
                </Collapsible>
              </>
            ) : null}
          </CollapsibleGroup>
          </InspectorSearchBody>
        </aside>
      </div>
    </div>
  );
}
