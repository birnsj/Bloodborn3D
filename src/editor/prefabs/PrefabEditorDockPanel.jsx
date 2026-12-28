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
import { PrefabHierarchyPanel } from './PrefabHierarchyPanel.jsx';
import { PrefabWeaponPanel } from './PrefabWeaponPanel.jsx';
import { PrefabParentMenu } from './PrefabParentMenu.jsx';
import { prefabDefinitionFromOwnedWorld } from './prefabEditorCapture.js';
import { createEmptyPrefabDefinition, normalizePrefabDefinition } from '../../prefabs/PrefabDefinition.js';
import {
  applyInstanceEdit,
  isPrefabInstance,
  listOverrides,
  resetOverride,
  resolvePrefabInstance,
  validatePrefabInstance,
} from '../../prefabs/prefabInstance.js';
import { createPrefab } from '../../io/assetFileApi.js';
import { createDefaultWeaponBlock } from '../../prefabs/weaponPrefab.js';

function snapshotDraft({ name, weapon, parentId }) {
  return JSON.stringify({ name, weapon: weapon || null, parentId: parentId || null });
}

export function PrefabEditorDockPanel({ api }) {
  const {
    registry,
    getPrefabDefinition,
    savePrefabDefinition,
    notify,
    setStatus,
    assetResolver,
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
  const [parentId, setParentId] = useState(null);
  const [baselineKey, setBaselineKey] = useState('');
  const [saving, setSaving] = useState(false);
  const [parentMenuAnchor, setParentMenuAnchor] = useState(null);

  // The dock tab carries the prefab name, as the other asset editor tabs do.
  useEffect(() => {
    if (api && raw?.name) api.setTitle?.(raw.name);
  }, [api, raw?.name]);

  useEffect(() => subscribePrefabEditorAsset(setSessionId), []);
  useEffect(() => session.subscribe(() => setMapSnap(session.snapshot())), [session]);

  const prefabId = sessionId || pickDefaultPrefabAssetId(registry);
  const items = useMemo(
    () => listByKind(registry, ASSET_KINDS.prefab).map((entry) => toCatalogAsset(entry)),
    [registry],
  );
  const parentCandidates = useMemo(
    () => items.filter((asset) => asset.id !== prefabId),
    [items, prefabId],
  );

  const loadPrefab = useCallback(async (id) => {
    if (!id) {
      setRaw(null);
      setEffective(null);
      session.loadEmpty('Prefab');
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
      setParentId(nextRaw.parentId || null);
      setBaselineKey(snapshotDraft({
        name: resolved.name || nextRaw.name || id,
        weapon: resolved.weapon || null,
        parentId: nextRaw.parentId || null,
      }));
      session.loadActors(resolved.actors || [], resolved.name || 'Prefab');
    } catch (err) {
      notify(err.message || `Prefab not found: ${id}`);
    }
  }, [getPrefabDefinition, notify, session]);

  const draftDirty = snapshotDraft({ name, weapon, parentId }) !== baselineKey;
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
    setBaselineKey(snapshotDraft({ name: nextName, weapon, parentId }));
    setRaw((prev) => (prev ? { ...prev, name: nextName } : prev));
    setEffective((prev) => (prev ? { ...prev, name: nextName } : prev));
  });

  const buildSaveDefinition = useCallback(() => {
    if (!raw) return null;
    const captured = prefabDefinitionFromOwnedWorld(mapSnap.world, {
      ...effective,
      id: raw.id,
      name,
      weapon: weapon || undefined,
    });
    if (!isPrefabInstance(raw) && !parentId) {
      return normalizePrefabDefinition({
        ...captured,
        id: raw.id,
        name,
        parentId: null,
        overrides: {},
        weapon: weapon || undefined,
      });
    }
    const nextEffective = {
      ...effective,
      ...captured,
      id: raw.id,
      name,
      parentId: parentId || raw.parentId,
      weapon: weapon || undefined,
    };
    const instanceBase = normalizePrefabDefinition({
      ...raw,
      id: raw.id,
      name,
      parentId: parentId || raw.parentId,
    });
    const edited = applyInstanceEdit(
      { ...effective, name: effective?.name, parentId: parentId || raw.parentId },
      nextEffective,
      parentDef,
    );
    return normalizePrefabDefinition({
      ...instanceBase,
      overrides: edited.overrides || {},
    });
  }, [raw, effective, mapSnap.world, name, weapon, parentId, parentDef]);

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
  useDraftUndoHotkey({
    rootRef,
    undo: () => session.undo(),
    redo: () => session.redo(),
  });

  useEffect(() => {
    const onKey = (e) => {
      if (!(e.target instanceof Node) || !rootRef.current?.contains(e.target)) return;
      const key = e.key.toLowerCase();
      if (key === 'delete' || key === 'backspace') {
        if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
        e.preventDefault();
        session.deleteSelected();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [session]);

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
      folder: entry?.folder || 'Project Content/Prefabs',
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
    session.loadActors(resolved.actors || [], resolved.name || name);
  }, [raw, getPrefabDefinition, notify, session, weapon, name]);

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

  const overrides = raw && isPrefabInstance({ ...raw, parentId })
    ? listOverrides({ ...raw, parentId, overrides: raw.overrides }, parentDef)
    : [];

  return (
    <div className="bb-dock-panel bb-dock-panel--prefab-editor" ref={rootRef} tabIndex={-1}>
      <div className="bb-dock-panel__fill bb-prefab-editor-dock">
        <div className="bb-prefab-editor">
          <aside className="bb-prefab-editor__hierarchy">
            <PrefabHierarchyPanel
              session={session}
              world={mapSnap.world}
              selectedActorIds={mapSnap.selectedActorIds}
              disabled={!raw}
            />
          </aside>
          <PrefabEditorPreview
            session={session}
            world={mapSnap.world}
            revision={mapSnap.revision}
            selectedActorIds={mapSnap.selectedActorIds}
            assetResolver={assetResolver}
            prefabId={prefabId}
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
            <EditorActionBar
              groups={[
                {
                  label: 'Save',
                  actions: [
                    { label: 'Save', icon: <IconSave />, primary: true, disabled: !dirty || saving, onClick: () => { save().catch(() => {}); } },
                    { label: SAVE_AS_LABEL, icon: <IconSaveAs />, disabled: !raw, onClick: () => { onSaveAs().catch(() => {}); } },
                    { label: 'Undo', icon: <IconUndo />, disabled: !mapSnap.canUndo, onClick: () => session.undo() },
                    { label: 'Redo', icon: <IconRedo />, disabled: !mapSnap.canRedo, onClick: () => session.redo() },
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
            {parentId ? (
              <div className="bb-prefab-editor__overrides">
                <div className="bb-prefab-editor__section-title">Overrides</div>
                {overrides.length === 0 ? <div className="bb-muted">No overrides</div> : null}
                {overrides.map((row) => (
                  <div key={row.key} className="bb-prefab-editor__override">
                    <span>{row.key}</span>
                    <button
                      type="button"
                      className="bb-btn"
                      onClick={() => {
                        const next = resetOverride({ ...raw, parentId, overrides: raw.overrides }, row.key);
                        const resolved = resolvePrefabInstance({ ...next, name, parentId }, parentDef).definition;
                        setRaw({ ...raw, overrides: next.overrides });
                        setEffective(resolved);
                        setWeapon(resolved.weapon ? { ...resolved.weapon } : null);
                        session.loadActors(resolved.actors || [], resolved.name);
                      }}
                    >
                      Reset
                    </button>
                  </div>
                ))}
              </div>
            ) : null}
            {weapon ? (
              <PrefabWeaponPanel weapon={weapon} disabled={!raw} onChange={setWeapon} />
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
            <OwnedMapInspector
              session={session}
              world={mapSnap.world}
              selectedActorIds={mapSnap.selectedActorIds}
              showActorList={false}
            />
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
