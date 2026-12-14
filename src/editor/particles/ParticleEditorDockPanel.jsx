import { useCallback, useEffect, useMemo, useState } from 'react';
import { ASSET_KINDS, listByKind } from '../../assets/AssetRegistry.js';
import { toCatalogAsset } from '../../assets/assetCatalog.js';
import { useAssetBrowser } from '../assets/AssetBrowserContext.jsx';
import { AssetEditorPicker } from '../assets/AssetEditorPicker.jsx';
import { DEFAULT_PREVIEW_SKY } from '../materials/previewDisplayOptions.js';
import {
  getParticleEditorAssetId,
  setParticleEditorAssetId,
  subscribeParticleEditorAsset,
} from './particleEditorSession.js';
import { pickDefaultParticleAssetId } from './useOpenParticleEditor.js';
import { useParticleDraft } from './useParticleDraft.js';
import { ParticleEditor } from './ParticleEditor.jsx';

/**
 * Particle Editor (Level dock floating panel). Same shape as Material Editor:
 * flat panel, tab named after the asset, picker drop-down, draft Save/Cancel.
 */
export function ParticleEditorDockPanel({ api }) {
  const {
    registry,
    createNewParticle,
    duplicateParticle,
    notify,
    setStatus,
  } = useAssetBrowser();
  const [sessionId, setSessionId] = useState(getParticleEditorAssetId);
  const [classicOrbit, setClassicOrbit] = useState(false);
  const [sky, setSky] = useState(DEFAULT_PREVIEW_SKY);
  const [skyRotation, setSkyRotation] = useState(0);

  useEffect(() => subscribeParticleEditorAsset(setSessionId), []);

  const particleId = sessionId || pickDefaultParticleAssetId(registry);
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
  } = useParticleDraft(particleId);

  const items = useMemo(() => listByKind(registry, ASSET_KINDS.particle)
    .map((entry) => toCatalogAsset(entry, null))
    .filter(Boolean)
    .sort((a, b) => a.name.localeCompare(b.name)),
  // registry is replaced on create/save/refresh; revision is the mutable-world tick and is
  // already reflected by a new registry reference from AssetBrowserContext.
  [registry]);

  const tabName = draft?.name || null;
  useEffect(() => {
    if (api && tabName) api.setTitle?.(tabName);
  }, [api, tabName]);

  const selectParticle = useCallback(async (id) => {
    if (id === particleId) return;
    if (!(await confirmDiscard('Switch particle system'))) return;
    setParticleEditorAssetId(id);
  }, [particleId, confirmDiscard]);

  const onCreate = useCallback(async () => {
    if (!(await confirmDiscard('Create a new particle system'))) return;
    try {
      setStatus('Creating particle system…');
      const result = await createNewParticle({ name: 'New Particle System' });
      setParticleEditorAssetId(result.asset.id);
    } catch (err) {
      notify(err.message || 'Create failed');
    }
  }, [confirmDiscard, createNewParticle, notify, setStatus]);

  const onDuplicate = useCallback(async () => {
    if (!particleId || !baseline) return;
    if (!(await confirmDiscard('Duplicate this particle system'))) return;
    try {
      setStatus('Duplicating particle system…');
      const result = await duplicateParticle(particleId);
      setParticleEditorAssetId(result.asset.id);
    } catch (err) {
      notify(err.message || 'Duplicate failed');
    }
  }, [particleId, baseline, confirmDiscard, duplicateParticle, notify, setStatus]);

  const picker = (
    <AssetEditorPicker
      label="Particle"
      items={items}
      selectedId={particleId}
      onSelect={selectParticle}
      emptyText="No particle systems"
    />
  );

  const toolbar = (
    <div className="bb-particle-editor__actions">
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
    <div className="bb-dock-panel bb-dock-panel--particle-editor">
      <div className="bb-dock-panel__fill bb-particle-editor-dock">
        <ParticleEditor
          draft={draft}
          setDraft={setDraft}
          title={draft?.name || 'Particle System'}
          dirty={dirty}
          loading={loading}
          saving={saving}
          picker={picker}
          toolbar={toolbar}
          form={{
            onGestureBegin: beginGesture,
            onGestureCommit: commitGesture,
            onGestureCancel: cancelGesture,
          }}
          preview={{
            classicOrbit,
            onClassicOrbitChange: setClassicOrbit,
            sky,
            onSkyChange: setSky,
            skyRotation,
            onSkyRotationChange: setSkyRotation,
          }}
        />
      </div>
    </div>
  );
}
