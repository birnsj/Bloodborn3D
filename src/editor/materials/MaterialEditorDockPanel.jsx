import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { ASSET_KINDS, getMaterialDependents, listByKind } from '../../assets/AssetRegistry.js';
import { toCatalogAsset } from '../../assets/assetCatalog.js';
import { useAssetBrowser } from '../assets/AssetBrowserContext.jsx';
import { AssetEditorPicker } from '../assets/AssetEditorPicker.jsx';
import {
  appliedPreviewSky,
  getPreviewSkyPrefs,
  setPreviewSkyPrefs,
  subscribePreviewSkyPrefs,
} from './previewSkyPrefs.js';
import {
  getMaterialPreviewPrefs,
  setMaterialPreviewPrefs,
  subscribePreviewStagePrefs,
} from './previewStagePrefs.js';
import {
  getMaterialEditorAssetId,
  setMaterialEditorAssetId,
  subscribeMaterialEditorAsset,
} from './materialEditorSession.js';
import { pickDefaultAssetId } from './useOpenMaterialEditor.js';
import { useMaterialDraft } from './useMaterialDraft.js';
import { MaterialConvertPanel } from './MaterialConvertPanel.jsx';
import { MaterialEditor } from './MaterialEditor.jsx';
import { PbrGeneratorPanel } from './PbrGeneratorPanel.jsx';
import { useDraftSaveHotkey } from '../useDraftSaveHotkey.js';
import { useEditorDialogs } from '../../ui/dialogs/EditorDialogContext.jsx';
import { SAVE_AS_LABEL, promptSaveAsName, saveAsPayload } from '../saveAs.js';
import { materialDraftToSavePayload } from './materialDraft.js';

const NEW_MATERIAL_BASE_COLOR = '#8a9099';

/**
 * Material Editor (Level dock tab, tab beside the Viewport tab). Same shape as the Texture Editor: a flat
 * panel, the tab named after the material, and the material chosen in a drop-down.
 * Save/Cancel and undo are draft-local; the PBR generator replaces the body while open.
 */
export function MaterialEditorDockPanel({ api }) {
  const {
    registry,
    materialDefs,
    revision,
    assetResolver,
    createNewMaterial,
    duplicateMaterial,
    notify,
    setStatus,
    getMaterialDefinition,
  } = useAssetBrowser();
  const { prompt } = useEditorDialogs();
  const [sessionId, setSessionId] = useState(getMaterialEditorAssetId);
  const [pbrOpen, setPbrOpen] = useState(false);
  const materialPreview = useSyncExternalStore(
    subscribePreviewStagePrefs,
    getMaterialPreviewPrefs,
    getMaterialPreviewPrefs,
  );
  const shape = materialPreview.shape;
  const showFloor = materialPreview.showFloor;
  const skyPrefs = useSyncExternalStore(subscribePreviewSkyPrefs, getPreviewSkyPrefs);
  const sky = appliedPreviewSky(skyPrefs);
  const skyRotation = skyPrefs.skyRotation;
  const setSky = useCallback((next) => { setPreviewSkyPrefs({ sky: next }); }, []);
  const setSkyRotation = useCallback((next) => { setPreviewSkyPrefs({ skyRotation: next }); }, []);

  useEffect(() => subscribeMaterialEditorAsset(setSessionId), []);

  const materialId = sessionId || pickDefaultAssetId(registry);
  const {
    baseline,
    draft,
    setDraft,
    loading,
    saving,
    dirty,
    canUndo,
    canRedo,
    confirmDiscard,
    cancel,
    save,
    undo,
    redo,
    beginGesture,
    commitGesture,
    cancelGesture,
    adoptSaved,
    resetToBaseline,
    instance,
    convertToInstance,
  } = useMaterialDraft(materialId);
  const [convertOpen, setConvertOpen] = useState(false);
  const [converting, setConverting] = useState(false);
  const rootRef = useRef(null);

  useDraftSaveHotkey({
    rootRef,
    dirty,
    saving,
    save,
    enabled: !pbrOpen && !convertOpen,
  });

  const items = useMemo(() => listByKind(registry, ASSET_KINDS.material)
    .map((entry) => toCatalogAsset(entry, materialDefs[entry.id] || null))
    .filter(Boolean)
    .sort((a, b) => a.name.localeCompare(b.name)),
  [registry, materialDefs, revision]);

  // The dock tab carries the material name, as the Texture Editor tab carries its texture.
  const tabName = draft?.name || null;
  useEffect(() => {
    if (api && tabName) api.setTitle?.(tabName);
  }, [api, tabName]);

  const selectMaterial = useCallback(async (id) => {
    if (id === materialId) return;
    if (!(await confirmDiscard('Switch material'))) return;
    setMaterialEditorAssetId(id);
  }, [materialId, confirmDiscard]);

  const onCreate = useCallback(async () => {
    if (!(await confirmDiscard('Create a new material'))) return;
    try {
      setStatus('Creating material…');
      const result = await createNewMaterial({ name: 'New Material', baseColor: NEW_MATERIAL_BASE_COLOR });
      setMaterialEditorAssetId(result.asset.id);
    } catch (err) {
      notify(err.message || 'Create failed');
    }
  }, [confirmDiscard, createNewMaterial, notify, setStatus]);

  const onDuplicate = useCallback(async () => {
    if (!materialId || !baseline) return;
    if (!(await confirmDiscard('Duplicate this material'))) return;
    try {
      setStatus('Duplicating material…');
      const result = await duplicateMaterial(materialId);
      setMaterialEditorAssetId(result.asset.id);
    } catch (err) {
      notify(err.message || 'Duplicate failed');
    }
  }, [materialId, baseline, confirmDiscard, duplicateMaterial, notify, setStatus]);

  // The current draft, unsaved edits included, becomes a new material; the open one stays as last saved.
  const onSaveAs = useCallback(async () => {
    if (!draft) return;
    const name = await promptSaveAsName(prompt, { kindLabel: 'Material', currentName: draft.name });
    if (!name) return;
    try {
      setStatus('Saving material as…');
      const result = await createNewMaterial(saveAsPayload(materialDraftToSavePayload(draft), name));
      setMaterialEditorAssetId(result.asset.id);
    } catch (err) {
      notify(err.message || 'Save As failed');
    }
  }, [draft, prompt, createNewMaterial, notify, setStatus]);

  // An instance of the open material (or of its parent, when the open material is itself an instance).
  const onCreateInstance = useCallback(async () => {
    const parentId = instance ? instance.parentId : materialId;
    const parentName = instance ? (instance.parent?.name || 'Material') : (baseline?.name || 'Material');
    if (!parentId || (instance && !instance.parent)) return;
    if (!(await confirmDiscard('Create an instance'))) return;
    try {
      setStatus('Creating material instance…');
      const result = await createNewMaterial({ name: `${parentName} Instance`, parentId, overrides: {} });
      setMaterialEditorAssetId(result.asset.id);
    } catch (err) {
      notify(err.message || 'Create instance failed');
    }
  }, [instance, materialId, baseline, confirmDiscard, createNewMaterial, notify, setStatus]);

  const onOpenParent = useCallback(async (parentId) => {
    if (!(await confirmDiscard('Open the parent material'))) return;
    setMaterialEditorAssetId(parentId);
  }, [confirmDiscard]);

  // Parents a standalone material could be converted to: other standalone materials with the same shading model.
  const convertCandidates = useMemo(() => listByKind(registry, ASSET_KINDS.material)
    .filter((e) => e.id !== materialId && !e.meta?.parentId
      && (e.meta?.shadingModel || 'standard') === (baseline?.shadingModel || 'standard'))
    .map((e) => ({ id: e.id, name: e.name }))
    .sort((a, b) => a.name.localeCompare(b.name)),
  [registry, materialId, baseline?.shadingModel]);
  const hasDependents = getMaterialDependents(registry, materialId).length > 0;
  const canConvert = Boolean(baseline) && !instance && !dirty && !hasDependents && convertCandidates.length > 0;

  const onConvert = useCallback(async (parentDef, overrides) => {
    setConverting(true);
    try {
      await convertToInstance(parentDef, overrides);
      setConvertOpen(false);
    } catch {
      /* the hook already reported it; keep the panel open */
    } finally {
      setConverting(false);
    }
  }, [convertToInstance]);

  // The generator writes maps onto a standalone material, so it is not offered on an instance.
  const canGeneratePbr = Boolean(baseline?.baseColorMapId) && !instance;
  const openPbr = useCallback(async () => {
    if (!canGeneratePbr) return;
    if (!(await confirmDiscard('Open PBR generator'))) return;
    // Apply reads stable UV and maps, so the draft must match the saved baseline first.
    resetToBaseline();
    setPbrOpen(true);
  }, [canGeneratePbr, confirmDiscard, resetToBaseline]);

  const onPbrApplied = useCallback((saved) => {
    adoptSaved(saved);
    setPbrOpen(false);
  }, [adoptSaved]);

  if (convertOpen && baseline) {
    return (
      <div className="bb-dock-panel bb-dock-panel--material-editor">
        <div className="bb-dock-panel__fill bb-material-editor-dock">
          <MaterialConvertPanel
            material={baseline}
            candidates={convertCandidates}
            getMaterialDefinition={getMaterialDefinition}
            onConvert={onConvert}
            onClose={() => setConvertOpen(false)}
            busy={converting}
          />
        </div>
      </div>
    );
  }

  if (pbrOpen && baseline) {
    return (
      <div className="bb-dock-panel bb-dock-panel--material-editor">
        <div className="bb-dock-panel__fill bb-material-editor-dock">
          <PbrGeneratorPanel
            material={baseline}
            onClose={() => setPbrOpen(false)}
            onApplied={onPbrApplied}
          />
        </div>
      </div>
    );
  }

  const picker = (
    <AssetEditorPicker
      label="Material"
      items={items}
      selectedId={materialId}
      onSelect={selectMaterial}
      emptyText="No materials"
    />
  );

  const toolbar = (
    <div className="bb-material-editor__actions">
      <button type="button" className="bb-btn" disabled={saving} onClick={() => { void onCreate(); }}>
        New
      </button>
      <button
        type="button"
        className="bb-btn"
        disabled={!baseline || saving}
        onClick={() => { void onDuplicate(); }}
      >
        Duplicate
      </button>
      <button
        type="button"
        className="bb-btn"
        disabled={!baseline || saving || loading || Boolean(instance?.problem)}
        title="Create a material that inherits from this one and overrides only what you change"
        onClick={() => { void onCreateInstance(); }}
      >
        New Instance
      </button>
      <button
        type="button"
        className="bb-btn"
        disabled={!canConvert || saving || loading}
        title={hasDependents
          ? 'Other materials are instances of this one, so it must stay standalone'
          : 'Make this material an instance of another, keeping only the fields that differ'}
        onClick={() => setConvertOpen(true)}
      >
        Convert to Instance…
      </button>
      <button
        type="button"
        className="bb-btn"
        disabled={!canGeneratePbr || saving || loading}
        title={canGeneratePbr
          ? 'Generate normal, roughness, height and AO maps from the base-color texture'
          : 'Requires a base-color texture'}
        onClick={() => { void openPbr(); }}
      >
        Generate PBR Maps
      </button>
      <button type="button" className="bb-btn" disabled={!canUndo || saving || loading} onClick={undo}>
        Undo
      </button>
      <button type="button" className="bb-btn" disabled={!canRedo || saving || loading} onClick={redo}>
        Redo
      </button>
      <button type="button" className="bb-btn" disabled={!dirty || saving || loading} onClick={cancel}>
        Cancel
      </button>
      <button
        type="button"
        className="bb-btn bb-btn--primary"
        disabled={!dirty || saving || loading}
        onClick={() => { save().catch(() => {}); }}
      >
        {saving ? 'Saving…' : 'Save'}
      </button>
      <button
        type="button"
        className="bb-btn"
        disabled={!draft || saving || loading}
        onClick={() => { void onSaveAs(); }}
      >
        {SAVE_AS_LABEL}
      </button>
    </div>
  );

  return (
    <div className="bb-dock-panel bb-dock-panel--material-editor" ref={rootRef}>
      <div className="bb-dock-panel__fill bb-material-editor-dock">
        <MaterialEditor
          draft={draft}
          setDraft={setDraft}
          title={draft?.name || 'Material'}
          dirty={dirty}
          loading={loading}
          saving={saving}
          picker={picker}
          toolbar={toolbar}
          preview={{
            getTextureUrl: assetResolver?.getTextureUrl || null,
            shape,
            onShapeChange: (next) => setMaterialPreviewPrefs({ shape: next }),
            showFloor,
            sky,
            onSkyChange: setSky,
            skyRotation,
            onSkyRotationChange: setSkyRotation,
          }}
          instance={instance}
          onOpenParent={onOpenParent}
          form={{
            onGestureBegin: beginGesture,
            onGestureCommit: commitGesture,
            onGestureCancel: cancelGesture,
          }}
        />
      </div>
    </div>
  );
}
