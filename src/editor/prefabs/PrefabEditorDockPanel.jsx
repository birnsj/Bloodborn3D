import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ASSET_KINDS, findAsset, listByKind } from '../../assets/AssetRegistry.js';
import { toCatalogAsset } from '../../assets/assetCatalog.js';
import { useAssetBrowser } from '../assets/AssetBrowserContext.jsx';
import { AssetEditorPicker } from '../assets/AssetEditorPicker.jsx';
import {
  getPrefabEditorAssetId,
  setPrefabEditorAssetId,
  subscribePrefabEditorAsset,
} from './prefabEditorSession.js';
import { pickDefaultPrefabAssetId } from './useOpenPrefabEditor.js';
import { useDraftSaveHotkey } from '../useDraftSaveHotkey.js';
import { useDraftUndoHotkey } from '../useDraftUndoHotkey.js';
import { useAssetCloseGuard } from '../useAssetCloseGuard.js';
import { allowAssetChange } from '../persistence/assetCloseGuard.js';
import { useAdoptExternalAssetName } from '../assets/useAdoptExternalAssetName.js';
import { useEditorDialogs } from '../../ui/dialogs/EditorDialogContext.jsx';
import { SAVE_AS_LABEL, promptSaveAsName } from '../saveAs.js';
import { EditorActionBar } from '../layout/EditorActionBar.jsx';
import { EditorIdentityBar } from '../layout/EditorIdentityBar.jsx';
import { Collapsible, CollapsibleGroup, CollapsibleGroupToolbar } from '../../ui/Collapsible.jsx';
import { InspectorSearchBody } from '../../ui/InspectorSearchBody.jsx';
import {
  IconCancel,
  IconCopy,
  IconPlus,
  IconRedo,
  IconSave,
  IconSaveAs,
  IconUndo,
} from '../../ui/icons.jsx';
import { createOwnedMapSession } from '../ownedMap/ownedMapSession.js';
import { OwnedMapInspector } from '../ownedMap/OwnedMapInspector.jsx';
import { PrefabEditorPreview } from './PrefabEditorPreview.jsx';
import { OwnedMapHierarchyPanel } from '../ownedMap/OwnedMapHierarchyPanel.jsx';
import { useOwnedMapHotkeys } from '../ownedMap/useOwnedMapHotkeys.js';
import { PrefabWeaponPanel } from './PrefabWeaponPanel.jsx';
import { PrefabHealthPanel } from './PrefabHealthPanel.jsx';
import { PrefabPlayerPanel } from './PrefabPlayerPanel.jsx';
import { PrefabParentMenu } from './PrefabParentMenu.jsx';
import { buildPrefabEditorSaveDefinition } from './prefabEditorDraft.js';
import { createEmptyPrefabDefinition, normalizePrefabDefinition } from '../../prefabs/PrefabDefinition.js';
import {
  isPrefabInstance,
  listOverrides,
  resetOverride,
  resolvePrefabInstance,
  validatePrefabInstance,
} from '../../prefabs/prefabInstance.js';
import { createPrefab } from '../../io/assetFileApi.js';
import { prefabInstanceFolder } from '../../assets/prefabInstanceFolder.js';
import { createDefaultWeaponBlock } from '../../prefabs/weaponPrefab.js';
import { createDefaultHealthBlock, normalizeHealthBlock } from '../../prefabs/healthPrefab.js';
import { createDefaultPlayerBlock, normalizePlayerBlock } from '../../prefabs/playerPrefab.js';
import { NpcCharacterDetailsSection } from '../details/NpcCharacterDetailsSection.jsx';
import { helpProps } from '../../ui/hoverHelp/helpProps.js';
import {
  playerPrefabSupportsFirstPersonPreview,
  weaponAttachEquals,
} from './prefabFirstPersonPreview.js';
import {
  createPrefabEditorUndoState,
  notePrefabMapEdit,
  notePrefabPlayerEdit,
  prefabEditorCanRedo,
  prefabEditorCanUndo,
  redoPrefabEditor,
  resetPrefabEditorUndo,
  undoPrefabEditor,
} from './prefabEditorUndo.js';
import { clonePrefabSockets } from '../../prefabs/prefabSockets.js';
import { PrefabSocketInspector } from './PrefabSocketInspector.jsx';
import { usePrefabEditorSockets } from './usePrefabEditorSockets.js';

function snapshotDraft({ name, weapon, health, player, parentId, sockets }) {
  return JSON.stringify({
    name,
    weapon: weapon || null,
    health: health || null,
    player: player || null,
    parentId: parentId || null,
    sockets: sockets || [],
  });
}

export function PrefabEditorDockPanel({ api }) {
  const {
    registry,
    getPrefabDefinition,
    getControllerDefinition,
    savePrefabDefinition,
    notify,
    setStatus,
  } = useAssetBrowser();
  const { prompt } = useEditorDialogs();
  const rootRef = useRef(null);
  const [session] = useState(() => createOwnedMapSession());

  const [sessionId, setSessionId] = useState(getPrefabEditorAssetId);
  const [mapSnap, setMapSnap] = useState(() => session.snapshot());
  const [raw, setRaw] = useState(null);
  const [parentDef, setParentDef] = useState(null);
  const [effective, setEffective] = useState(null);
  const [name, setName] = useState('');
  const [weapon, setWeapon] = useState(null);
  const [health, setHealth] = useState(null);
  const [player, setPlayer] = useState(null);
  const [sockets, setSockets] = useState([]);
  const [selectedSocketId, setSelectedSocketId] = useState(null);
  const [weaponPrefabs, setWeaponPrefabs] = useState([]);
  const [parentId, setParentId] = useState(null);
  const [baselineKey, setBaselineKey] = useState('');
  const [saving, setSaving] = useState(false);
  const [parentMenuAnchor, setParentMenuAnchor] = useState(null);
  const [previewMode, setPreviewMode] = useState('prefab');
  const [previewAspect, setPreviewAspect] = useState('fit');
  const [controllerDoc, setControllerDoc] = useState(null);
  const [canUndo, setCanUndo] = useState(false);
  const [canRedo, setCanRedo] = useState(false);
  const undoRef = useRef(createPrefabEditorUndoState());
  const applyingHistoryRef = useRef(false);
  const lastMapRevRef = useRef(0);
  const playerRef = useRef(null);
  useEffect(() => {
    playerRef.current = player;
  }, [player]);

  // The dock tab carries the prefab name, as the other asset editor tabs do.
  useEffect(() => {
    if (api && raw?.name) api.setTitle?.(raw.name);
  }, [api, raw?.name]);

  useEffect(() => subscribePrefabEditorAsset(setSessionId), []);
  useEffect(() => {
    session.setSockets(sockets);
  }, [session, sockets, mapSnap.world]);
  const refreshUndoFlags = useCallback((snap = session.snapshot()) => {
    setCanUndo(prefabEditorCanUndo(undoRef.current, snap.canUndo));
    setCanRedo(prefabEditorCanRedo(undoRef.current, snap.canRedo));
  }, [session]);

  const refreshControllerDoc = useCallback((controllerAssetId) => {
    if (!controllerAssetId) {
      setControllerDoc(null);
      return;
    }
    void getControllerDefinition(controllerAssetId).then((doc) => {
      setControllerDoc(doc);
    }).catch(() => {
      setControllerDoc(null);
    });
  }, [getControllerDefinition]);

  useEffect(() => session.subscribe(() => {
    const snap = session.snapshot();
    setMapSnap(snap);
    if (applyingHistoryRef.current) {
      lastMapRevRef.current = snap.revision;
      refreshUndoFlags(snap);
      return;
    }
    if (snap.revision !== lastMapRevRef.current) {
      lastMapRevRef.current = snap.revision;
      if (snap.canUndo) notePrefabMapEdit(undoRef.current);
    }
    refreshUndoFlags(snap);
  }), [session, refreshUndoFlags]);

  const prefabId = sessionId || pickDefaultPrefabAssetId(registry);
  const items = useMemo(
    () => listByKind(registry, ASSET_KINDS.prefab).map((entry) => toCatalogAsset(entry)),
    [registry],
  );
  const parentCandidates = useMemo(
    () => items.filter((asset) => asset.id !== prefabId),
    [items, prefabId],
  );
  const materials = useMemo(
    () => listByKind(registry, ASSET_KINDS.material),
    [registry],
  );
  const controllers = useMemo(
    () => listByKind(registry, ASSET_KINDS.controller).map((entry) => toCatalogAsset(entry)),
    [registry],
  );

  useEffect(() => {
    let cancelled = false;
    const entries = listByKind(registry, ASSET_KINDS.prefab);
    void Promise.all(entries.map(async (entry) => {
      const def = await getPrefabDefinition(entry.id);
      if (!def) return null;
      let resolved = def;
      if (def.parentId) {
        const parent = await getPrefabDefinition(def.parentId);
        resolved = resolvePrefabInstance(def, parent).definition || def;
      }
      return resolved?.weapon ? toCatalogAsset(entry) : null;
    })).then((rows) => {
      if (!cancelled) setWeaponPrefabs(rows.filter(Boolean));
    }).catch(() => {
      if (!cancelled) setWeaponPrefabs([]);
    });
    return () => {
      cancelled = true;
    };
  }, [registry, getPrefabDefinition]);
  const selectedActor = mapSnap.selectedActorIds?.[0]
    ? mapSnap.world?.getActor?.(mapSnap.selectedActorIds[0])
    : null;
  const selectedNpc = selectedActor?.getComponent?.('NpcCharacter') || null;
  const firstPersonApplicable = playerPrefabSupportsFirstPersonPreview(player, controllerDoc);
  const shownPreviewMode = firstPersonApplicable ? previewMode : 'prefab';
  const selectedSocket = sockets.find((socket) => socket.id === selectedSocketId) || null;
  const {
    selectSocket,
    addSocket,
    removeSocket,
    renameSocket,
    changeSocket,
    commitSocketPose,
  } = usePrefabEditorSockets({
    sockets,
    setSockets,
    setSelectedSocketId,
    refreshUndoFlags,
    session,
    prompt,
  });

  const commitPlayer = useCallback((next, { record = true } = {}) => {
    const normalized = next ? normalizePlayerBlock(next) : null;
    const prev = playerRef.current;
    if (record && JSON.stringify(prev) !== JSON.stringify(normalized)) {
      notePrefabPlayerEdit(undoRef.current, prev, normalized);
      refreshUndoFlags();
    }
    setPlayer(normalized);
    if ((prev?.controllerAssetId || '') !== (normalized?.controllerAssetId || '')) {
      refreshControllerDoc(normalized?.controllerAssetId);
    }
  }, [refreshUndoFlags, refreshControllerDoc]);

  const loadPrefab = useCallback(async (id) => {
    if (!id) {
      setRaw(null);
      setEffective(null);
      session.loadEmpty('Prefab');
      resetPrefabEditorUndo(undoRef.current);
      lastMapRevRef.current = session.snapshot().revision;
      refreshUndoFlags();
      setControllerDoc(null);
      setPreviewMode('prefab');
      setSockets([]);
      setSelectedSocketId(null);
      return;
    }
    try {
      const nextRaw = await getPrefabDefinition(id);
      if (!nextRaw) {
        notify(`Prefab not found: ${id}`);
        return;
      }
      let parent = null;
      if (nextRaw.parentId) parent = await getPrefabDefinition(nextRaw.parentId);
      const resolved = resolvePrefabInstance(nextRaw, parent).definition || nextRaw;
      setRaw(nextRaw);
      setParentDef(parent);
      setEffective(resolved);
      setName(resolved.name || nextRaw.name || id);
      setWeapon(resolved.weapon ? { ...resolved.weapon } : null);
      setHealth(resolved.health ? { ...resolved.health } : null);
      setPlayer(resolved.player ? structuredClone(resolved.player) : null);
      setSockets(clonePrefabSockets(resolved.sockets));
      setSelectedSocketId(null);
      refreshControllerDoc(resolved.player?.controllerAssetId);
      setParentId(nextRaw.parentId || null);
      setBaselineKey(snapshotDraft({
        name: resolved.name || nextRaw.name || id,
        weapon: resolved.weapon || null,
        health: resolved.health || null,
        player: resolved.player || null,
        parentId: nextRaw.parentId || null,
        sockets: clonePrefabSockets(resolved.sockets),
      }));
      session.loadActors(resolved.actors || [], resolved.name || 'Prefab', resolved.sockets || []);
      resetPrefabEditorUndo(undoRef.current);
      lastMapRevRef.current = session.snapshot().revision;
      refreshUndoFlags();
      setPreviewMode('prefab');
    } catch (err) {
      notify(err.message || `Prefab not found: ${id}`);
    }
  }, [getPrefabDefinition, notify, session, refreshUndoFlags, refreshControllerDoc]);

  const draftDirty = snapshotDraft({ name, weapon, health, player, parentId, sockets }) !== baselineKey;
  const dirty = Boolean(raw) && (draftDirty || mapSnap.dirty);
  const dirtyRef = useRef(dirty);
  const loadedIdRef = useRef('');
  useEffect(() => {
    dirtyRef.current = dirty;
  });

  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      // A registry refresh re-runs this; it must not replace unsaved edits.
      if (cancelled || (dirtyRef.current && loadedIdRef.current === prefabId)) return;
      loadedIdRef.current = prefabId;
      void loadPrefab(prefabId);
    });
    return () => {
      cancelled = true;
    };
  }, [prefabId, loadPrefab]);

  useAdoptExternalAssetName(prefabId, dirty, (nextName) => {
    setName(nextName);
    setBaselineKey(snapshotDraft({ name: nextName, weapon, health, player, parentId, sockets }));
    setRaw((prev) => (prev ? { ...prev, name: nextName } : prev));
    setEffective((prev) => (prev ? { ...prev, name: nextName } : prev));
  });

  const buildSaveDefinition = useCallback(() => buildPrefabEditorSaveDefinition({
    raw,
    effective,
    world: mapSnap.world,
    name,
    weapon,
    health,
    player,
    sockets,
    parentId,
    parentDef,
  }), [raw, effective, mapSnap.world, name, weapon, health, player, sockets, parentId, parentDef]);

  const save = useCallback(async () => {
    const definition = buildSaveDefinition();
    if (!definition) return;
    if (isPrefabInstance(definition)) {
      const check = validatePrefabInstance(definition, (id) => (id === parentDef?.id ? parentDef : null));
      if (!check.ok) {
        const message = check.diagnostics[0]?.message || 'Invalid parent prefab';
        notify(message);
        throw new Error(message);
      }
    }
    setSaving(true);
    try {
      await savePrefabDefinition(definition);
      session.markSaved();
      await loadPrefab(definition.id);
    } catch (err) {
      notify(err.message || 'Save prefab failed');
      // Callers must know: a close, rename or move waits on this save.
      throw err;
    } finally {
      setSaving(false);
    }
  }, [buildSaveDefinition, parentDef, savePrefabDefinition, session, loadPrefab, notify]);

  const discard = useCallback(() => {
    void loadPrefab(prefabId);
  }, [loadPrefab, prefabId]);

  useAssetCloseGuard('prefabEditor', { label: 'Prefab', dirty, save, discard });
  useDraftSaveHotkey({ rootRef, dirty, saving, save });
  const undo = useCallback(() => {
    applyingHistoryRef.current = true;
    undoPrefabEditor(undoRef.current, {
      undoMap: () => session.undo(),
      setPlayer: (next) => {
        setPlayer(next);
        refreshControllerDoc(next?.controllerAssetId);
      },
      setSockets: (next) => {
        const cloned = clonePrefabSockets(next);
        setSockets(cloned);
        session.setSockets(cloned);
      },
    });
    setSockets(clonePrefabSockets(session.world.sockets));
    applyingHistoryRef.current = false;
    lastMapRevRef.current = session.snapshot().revision;
    setMapSnap(session.snapshot());
    refreshUndoFlags();
  }, [session, refreshUndoFlags, refreshControllerDoc]);

  const redo = useCallback(() => {
    applyingHistoryRef.current = true;
    redoPrefabEditor(undoRef.current, {
      redoMap: () => session.redo(),
      setPlayer: (next) => {
        setPlayer(next);
        refreshControllerDoc(next?.controllerAssetId);
      },
      setSockets: (next) => {
        const cloned = clonePrefabSockets(next);
        setSockets(cloned);
        session.setSockets(cloned);
      },
    });
    setSockets(clonePrefabSockets(session.world.sockets));
    applyingHistoryRef.current = false;
    lastMapRevRef.current = session.snapshot().revision;
    setMapSnap(session.snapshot());
    refreshUndoFlags();
  }, [session, refreshUndoFlags, refreshControllerDoc]);

  useDraftUndoHotkey({
    rootRef,
    undo,
    redo,
  });

  useOwnedMapHotkeys({
    rootRef,
    session,
    onDelete: () => {
      if (!selectedSocketId) return false;
      removeSocket(selectedSocketId);
      return true;
    },
  });

  const selectPrefab = useCallback(async (id) => {
    if (!(await allowAssetChange('prefabEditor'))) return;
    setPrefabEditorAssetId(id, { force: true });
  }, []);

  const onCreate = useCallback(async () => {
    if (!(await allowAssetChange('prefabEditor'))) return;
    const createdName = await prompt('Prefab name', {
      title: 'New Prefab',
      initialValue: 'Prefab',
      confirmLabel: 'Create',
    });
    if (!createdName) return;
    setStatus('Creating prefab…');
    const empty = createEmptyPrefabDefinition({ name: String(createdName).trim() || 'Prefab' });
    const result = await createPrefab({ ...empty, folder: 'Project Content/Prefabs' });
    const def = normalizePrefabDefinition(result.definition);
    if (def) {
      setPrefabEditorAssetId(def.id, { force: true });
      notify(`Created prefab ${def.name}`);
    }
  }, [prompt, setStatus, notify]);

  const onNewInstance = useCallback(async () => {
    if (!raw || isPrefabInstance(raw)) {
      notify('New Instance needs a standalone parent prefab.');
      return;
    }
    if (!(await allowAssetChange('prefabEditor'))) return;
    const createdName = await prompt('Instance name', {
      title: 'New Instance',
      initialValue: `${raw.name || 'Prefab'} Instance`,
      confirmLabel: 'Create',
    });
    if (!createdName) return;
    const entry = findAsset(registry, raw.id);
    const result = await createPrefab({
      name: String(createdName).trim() || `${raw.name} Instance`,
      parentId: raw.id,
      overrides: {},
      folder: prefabInstanceFolder({ parentFolder: entry?.folder }),
    });
    const def = normalizePrefabDefinition(result.definition);
    if (def) {
      setPrefabEditorAssetId(def.id, { force: true });
      notify(`Created instance ${def.name}`);
    }
  }, [raw, prompt, registry, notify]);

  const onChooseParent = useCallback(async (nextParentId) => {
    setParentMenuAnchor(null);
    if (!raw || !nextParentId || nextParentId === raw.id) return;
    const parent = await getPrefabDefinition(nextParentId);
    const candidate = normalizePrefabDefinition({
      ...raw,
      parentId: nextParentId,
      overrides: raw.overrides || {},
    });
    const check = validatePrefabInstance(candidate, () => parent);
    if (!check.ok) {
      notify(check.diagnostics[0]?.message || 'That prefab cannot be a parent.');
      return;
    }
    setParentDef(parent);
    setParentId(nextParentId);
    const resolved = resolvePrefabInstance(candidate, parent).definition;
    setEffective(resolved);
    setWeapon(resolved.weapon ? { ...resolved.weapon } : weapon);
    setHealth(resolved.health ? { ...resolved.health } : null);
    setPlayer(resolved.player ? structuredClone(resolved.player) : null);
    setSockets(clonePrefabSockets(resolved.sockets));
    setSelectedSocketId(null);
    refreshControllerDoc(resolved.player?.controllerAssetId);
    session.loadActors(resolved.actors || [], resolved.name || name, resolved.sockets || []);
    resetPrefabEditorUndo(undoRef.current);
    lastMapRevRef.current = session.snapshot().revision;
    refreshUndoFlags();
  }, [raw, getPrefabDefinition, notify, session, weapon, name, refreshUndoFlags, refreshControllerDoc]);

  const onSaveAs = useCallback(async () => {
    const nextName = await promptSaveAsName(prompt, { kindLabel: 'Prefab', currentName: name });
    if (!nextName) return;
    const definition = buildSaveDefinition();
    if (!definition) return;
    const entry = findAsset(registry, raw?.id);
    const result = await createPrefab({
      ...definition,
      id: undefined,
      name: nextName,
      folder: entry?.folder || 'Project Content/Prefabs',
    });
    const def = normalizePrefabDefinition(result.definition);
    if (def) {
      setPrefabEditorAssetId(def.id, { force: true });
      notify(`Saved prefab ${def.name}`);
    }
  }, [prompt, name, buildSaveDefinition, registry, raw, notify]);

  const liveDraft = buildSaveDefinition();
  const overrides = liveDraft && isPrefabInstance(liveDraft)
    ? listOverrides(liveDraft, parentDef)
    : [];

  return (
    <div className="bb-dock-panel bb-dock-panel--prefab-editor" ref={rootRef} tabIndex={-1}>
      <div className="bb-dock-panel__fill bb-prefab-editor-dock">
        <div className="bb-prefab-editor">
          <aside className="bb-owned-map-hierarchy-pane">
            <OwnedMapHierarchyPanel
              collapseKey="prefabEditor.hierarchy"
              rootLabel="prefab"
              session={session}
              world={mapSnap.world}
              selectedActorIds={mapSnap.selectedActorIds}
              disabled={!raw}
              sockets={sockets}
              selectedSocketId={selectedSocketId}
              onSelectSocket={selectSocket}
              onAddSocket={addSocket}
              onRemoveSocket={removeSocket}
              onRenameSocket={(id) => { void renameSocket(id); }}
            />
          </aside>
          <PrefabEditorPreview
            session={session}
            world={mapSnap.world}
            revision={mapSnap.revision}
            selectedActorIds={mapSnap.selectedActorIds}
            prefabId={prefabId}
            player={player}
            previewMode={shownPreviewMode}
            onPreviewMode={setPreviewMode}
            aspectId={previewAspect}
            onAspectId={setPreviewAspect}
            firstPersonApplicable={firstPersonApplicable}
            onWeaponAttachLive={(weaponAttach) => {
              const prev = playerRef.current;
              if (!prev) return;
              setPlayer(normalizePlayerBlock({ ...prev, weaponAttach }));
            }}
            onWeaponAttachCommit={(weaponAttach, startAttach) => {
              const prev = playerRef.current;
              if (!prev) return;
              const after = normalizePlayerBlock({ ...prev, weaponAttach });
              const before = normalizePlayerBlock({ ...prev, weaponAttach: startAttach });
              if (!weaponAttachEquals(before.weaponAttach, after.weaponAttach)) {
                notePrefabPlayerEdit(undoRef.current, before, after);
                refreshUndoFlags();
              }
              setPlayer(after);
            }}
            sockets={sockets}
            selectedSocketId={selectedSocketId}
            onSelectSocket={selectSocket}
            onCommitSocket={commitSocketPose}
          />
          <div className="bb-prefab-editor__sidebar">
            <EditorIdentityBar editorId="prefabEditor" />
            <AssetEditorPicker
              label="Prefab"
              items={items}
              selectedId={prefabId}
              onSelect={selectPrefab}
              emptyText="No prefabs"
            />
            <InspectorSearchBody
              helpId="prefabEditor.inspectorSearch"
              placeholder="Search inspector"
              ariaLabel="Search inspector"
            >
              <CollapsibleGroup showControls={false} storagePrefixes={['prefabEditor.']}>
                <div className="bb-prefab-editor__sidebar-toolbar">
                  <EditorActionBar
              label="Prefab Editor actions"
              groups={[
                {
                  label: 'Save',
                  actions: [
                    { label: 'Save', icon: <IconSave width={20} height={20} />, primary: true, large: true, disabled: !dirty || saving, onClick: () => { save().catch(() => {}); } },
                    { label: SAVE_AS_LABEL, icon: <IconSaveAs width={20} height={20} />, large: true, disabled: !raw, onClick: () => { onSaveAs().catch(() => {}); } },
                    { label: 'Undo', icon: <IconUndo width={20} height={20} />, large: true, disabled: !canUndo, onClick: undo },
                    { label: 'Redo', icon: <IconRedo width={20} height={20} />, large: true, disabled: !canRedo, onClick: redo },
                    { label: 'Cancel', icon: <IconCancel />, disabled: !dirty, onClick: discard },
                  ],
                },
                {
                  label: 'Create',
                  actions: [
                    { label: 'New', icon: <IconPlus />, onClick: () => { onCreate().catch(() => {}); } },
                    { label: 'Duplicate', icon: <IconCopy />, disabled: !raw, onClick: () => { onSaveAs().catch(() => {}); } },
                    { label: 'New Instance', icon: <IconPlus />, disabled: !raw || isPrefabInstance(raw), onClick: () => { onNewInstance().catch(() => {}); } },
                  ],
                },
              ]}
            />
            <CollapsibleGroupToolbar collapseHelpProps={helpProps('details.collapseAll')} />
            </div>
            <Collapsible title="Prefab" storageKey="prefabEditor.prefab" defaultOpen>
            <label className="bb-field">
              <span className="bb-field__label">Name</span>
              <input
                className="bb-input"
                value={name}
                disabled={!raw}
                aria-label="Prefab name"
                onChange={(e) => setName(e.target.value)}
              />
            </label>
            <div className="bb-prefab-editor__parent-row">
              <button
                type="button"
                className="bb-btn"
                disabled={!raw}
                onClick={(event) => {
                  const button = event.currentTarget;
                  setParentMenuAnchor({
                    button,
                    getBoundingClientRect: () => button.getBoundingClientRect(),
                    contains: (node) => button.contains(node),
                  });
                }}
              >
                Choose parent prefab
              </button>
              {parentId ? <span className="bb-prefab-editor__parent-id">{parentDef?.name || parentId}</span> : null}
            </div>
            </Collapsible>
            {parentId ? (
              <Collapsible title="Overrides" storageKey="prefabEditor.overrides" defaultOpen>
                {overrides.length === 0 ? <div className="bb-muted">No overrides</div> : null}
                {overrides.map((row) => (
                  <div key={row.key} className="bb-prefab-editor__override">
                    <span>{row.key}</span>
                    <button
                      type="button"
                      className="bb-btn"
                      onClick={() => {
                        const live = buildSaveDefinition();
                        const next = resetOverride(live || { ...raw, parentId, overrides: raw.overrides }, row.key);
                        const resolved = resolvePrefabInstance({ ...next, name, parentId }, parentDef).definition;
                        setRaw({ ...raw, overrides: next.overrides });
                        setEffective(resolved);
                        setWeapon(resolved.weapon ? { ...resolved.weapon } : null);
                        setHealth(resolved.health ? { ...resolved.health } : null);
                        commitPlayer(resolved.player ? structuredClone(resolved.player) : null);
                        setSockets(clonePrefabSockets(resolved.sockets));
                        setSelectedSocketId(null);
                        session.loadActors(resolved.actors || [], resolved.name, resolved.sockets || []);
                        lastMapRevRef.current = session.snapshot().revision;
                      }}
                    >
                      Reset
                    </button>
                  </div>
                ))}
              </Collapsible>
            ) : null}
            {weapon ? (
              <Collapsible title="Weapon" storageKey="prefabEditor.weapon" defaultOpen>
                <PrefabWeaponPanel weapon={weapon} disabled={!raw} onChange={setWeapon} />
              </Collapsible>
            ) : (
              <button
                type="button"
                className="bb-btn"
                disabled={!raw || Boolean(parentId)}
                onClick={() => setWeapon(createDefaultWeaponBlock())}
              >
                Add weapon block
              </button>
            )}
            {health ? (
              <Collapsible title="Health" storageKey="prefabEditor.health" defaultOpen>
                <PrefabHealthPanel
                  health={health}
                  disabled={!raw}
                  onChange={(next) => setHealth(normalizeHealthBlock(next))}
                  onRemove={parentId ? undefined : () => setHealth(null)}
                />
              </Collapsible>
            ) : (
              <button
                type="button"
                className="bb-btn"
                disabled={!raw || Boolean(parentId)}
                onClick={() => setHealth(createDefaultHealthBlock())}
              >
                Add Health
              </button>
            )}
            {player ? (
              <Collapsible title="Player" storageKey="prefabEditor.player" defaultOpen>
                <PrefabPlayerPanel
                  player={player}
                  disabled={!raw}
                  controllers={controllers}
                  weapons={weaponPrefabs}
                  onChange={(next) => commitPlayer(next)}
                  onRemove={parentId ? undefined : () => commitPlayer(null)}
                />
              </Collapsible>
            ) : (
              <button
                type="button"
                className="bb-btn"
                disabled={!raw || Boolean(parentId)}
                onClick={() => commitPlayer(createDefaultPlayerBlock())}
              >
                Add Player
              </button>
            )}
            <button
              type="button"
              className="bb-btn"
              disabled={!raw}
              onClick={() => session.placeNpcCharacter({ x: 0, y: 0, z: 0 })}
              {...helpProps('toolbar.npcCharacter')}
            >
              Add NPC Character
            </button>
            {selectedNpc ? (
              <NpcCharacterDetailsSection
                npc={selectedNpc}
                actorId={selectedActor.id}
                disabled={!raw}
                materials={materials}
                updateSelectedNpcCharacter={(partial) => session.updateSelectedNpcCharacter(partial)}
                storageKey="prefabEditor.npcCharacter"
              />
            ) : null}
            {selectedSocket ? (
              <Collapsible title="Socket" storageKey="prefabEditor.socket" defaultOpen>
                <PrefabSocketInspector
                  socket={selectedSocket}
                  disabled={!raw}
                  onChange={changeSocket}
                />
              </Collapsible>
            ) : selectedActor ? (
              <Collapsible title="Transform" storageKey="prefabEditor.transform" defaultOpen>
                <OwnedMapInspector
                  session={session}
                  world={mapSnap.world}
                  selectedActorIds={mapSnap.selectedActorIds}
                  showActorList={false}
                />
              </Collapsible>
            ) : null}
            </CollapsibleGroup>
            </InspectorSearchBody>
          </div>
        </div>
        {parentMenuAnchor ? (
          <PrefabParentMenu
            anchor={parentMenuAnchor}
            assets={parentCandidates}
            onPick={(id) => { void onChooseParent(id); }}
            onClose={() => setParentMenuAnchor(null)}
          />
        ) : null}
      </div>
    </div>
  );
}
