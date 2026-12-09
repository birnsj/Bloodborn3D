import { useCallback, useEffect, useMemo, useState } from 'react';
import { ASSET_KINDS, listByKind } from '../../assets/AssetRegistry.js';
import { toCatalogAsset } from '../../assets/assetCatalog.js';
import { useAssetBrowser } from '../assets/AssetBrowserContext.jsx';
import { AssetEditorPicker } from '../assets/AssetEditorPicker.jsx';
import { DEFAULT_PREVIEW_SKY } from './previewDisplayOptions.js';
import {
  getMaterialEditorAssetId,
  setMaterialEditorAssetId,
  subscribeMaterialEditorAsset,
} from './materialEditorSession.js';
import { pickDefaultAssetId } from './useOpenMaterialEditor.js';
import { useMaterialDraft } from './useMaterialDraft.js';
import { MaterialEditor } from './MaterialEditor.jsx';
import { PbrGeneratorPanel } from './PbrGeneratorPanel.jsx';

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
  } = useAssetBrowser();
  const [sessionId, setSessionId] = useState(getMaterialEditorAssetId);
  const [pbrOpen, setPbrOpen] = useState(false);
  const [shape, setShape] = useState('sphere');
  const [showFloor, setShowFloor] = useState(true);
  const [sky, setSky] = useState(DEFAULT_PREVIEW_SKY);
  const [skyRotation, setSkyRotation] = useState(0);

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
  } = useMaterialDraft(materialId);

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

  const canGeneratePbr = Boolean(baseline?.baseColorMapId);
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
    </div>
  );

  return (
    <div className="bb-dock-panel bb-dock-panel--material-editor">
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
            onShapeChange: setShape,
            showFloor,
            onShowFloorChange: setShowFloor,
            sky,
            onSkyChange: setSky,
            skyRotation,
            onSkyRotationChange: setSkyRotation,
          }}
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
