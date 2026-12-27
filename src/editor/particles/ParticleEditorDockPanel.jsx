import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { ASSET_KINDS, listByKind } from '../../assets/AssetRegistry.js';
import { particleListLabel, toCatalogAsset } from '../../assets/assetCatalog.js';
import { useEditor } from '../EditorContext.jsx';
import { useAssetBrowser } from '../assets/AssetBrowserContext.jsx';
import { AssetEditorPicker } from '../assets/AssetEditorPicker.jsx';
import {
  appliedPreviewSky,
  getPreviewSkyPrefs,
  setPreviewSkyPrefs,
  subscribePreviewSkyPrefs,
} from '../materials/previewSkyPrefs.js';
import {
  getParticlePreviewPrefs,
  subscribePreviewStagePrefs,
} from '../materials/previewStagePrefs.js';
import {
  getParticleEditorAssetId,
  setParticleEditorAssetId,
  subscribeParticleEditorAsset,
} from './particleEditorSession.js';
import {
  markParticleEditorAssetMissing,
  pickDefaultParticleAssetId,
  resolveParticleEditorAssetId,
} from './particleEditorOpen.js';
import { readLatestParticleOpenArt, writeLatestParticleOpenArt } from './particleOpenArtLatest.js';
import { useParticleDraft } from './useParticleDraft.js';
import { ParticleEditor } from './ParticleEditor.jsx';
import { useDraftSaveHotkey } from '../useDraftSaveHotkey.js';
import { useDraftUndoHotkey } from '../useDraftUndoHotkey.js';
import { useAssetCloseGuard } from '../useAssetCloseGuard.js';
import { allowAssetChange } from '../persistence/assetCloseGuard.js';
import { useEditorDialogs } from '../../ui/dialogs/EditorDialogContext.jsx';
import { SAVE_AS_LABEL, promptSaveAsName, saveAsPayload } from '../saveAs.js';
import { particleSystemDefinitionForDuplicate } from '../../particles/ParticleSystemDefinition.js';
import { EditorActionBar } from '../layout/EditorActionBar.jsx';
import {
  IconCancel,
  IconCopy,
  IconPlus,
  IconRedo,
  IconSave,
  IconSaveAs,
  IconUndo,
} from '../../ui/icons.jsx';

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
  const { world, revision } = useEditor();
  const { prompt } = useEditorDialogs();
  const [sessionId, setSessionId] = useState(getParticleEditorAssetId);
  const particlePreview = useSyncExternalStore(
    subscribePreviewStagePrefs,
    getParticlePreviewPrefs,
    getParticlePreviewPrefs,
  );
  // Fog / PP default off: level World fog/PP are tuned for large scenes and blank this small preview.
  const {
    classicOrbit,
    showFloor,
    showPivot,
    showFog,
    showPostProcessing,
  } = particlePreview;
  const skyPrefs = useSyncExternalStore(subscribePreviewSkyPrefs, getPreviewSkyPrefs);
  const sky = appliedPreviewSky(skyPrefs);
  const skyRotation = skyPrefs.skyRotation;
  const setSky = useCallback((next) => { setPreviewSkyPrefs({ sky: next }); }, []);
  const setSkyRotation = useCallback((next) => { setPreviewSkyPrefs({ skyRotation: next }); }, []);

  useEffect(() => subscribeParticleEditorAsset(setSessionId), []);

  const latestParticleId = readLatestParticleOpenArt()?.particleId || null;
  // The last opened or picked particle wins. A missing id falls back to Engine Content.
  const particleId = resolveParticleEditorAssetId(registry, [sessionId, latestParticleId]);
  const {
    baseline,
    draft,
    setDraft,
    loading,
    loadFailed,
    saving,
    dirty,
    canUndo,
    canRedo,
    cancel,
    save,
    undo,
    redo,
    beginGesture,
    commitGesture,
    cancelGesture,
  } = useParticleDraft(particleId);
  useAssetCloseGuard('particleEditor', { label: 'Particle system', dirty, save, discard: cancel });

  // Pin the resolved asset. Forced: this only runs when the session id is empty or gone.
  useEffect(() => {
    if (!particleId || particleId === sessionId) return;
    setParticleEditorAssetId(particleId, { force: true });
  }, [particleId, sessionId]);

  useEffect(() => {
    if (!loadFailed || !registry?.assets?.length) return;
    markParticleEditorAssetMissing(particleId);
    const fallback = pickDefaultParticleAssetId(registry);
    if (fallback && fallback !== particleId) {
      setParticleEditorAssetId(fallback, { force: true });
      return;
    }
    notify('Particle system not found');
  }, [loadFailed, particleId, registry, notify]);

  const rootRef = useRef(null);

  useDraftSaveHotkey({
    rootRef,
    dirty,
    saving,
    save,
  });
  useDraftUndoHotkey({ rootRef, undo, redo });

  const items = useMemo(() => listByKind(registry, ASSET_KINDS.particle)
    .map((entry) => {
      const item = toCatalogAsset(entry, null, { registry });
      if (!item) return null;
      return { ...item, name: particleListLabel(item, registry) };
    })
    .filter(Boolean)
    .sort((a, b) => a.name.localeCompare(b.name)),
  // registry is replaced on create/save/refresh; revision is the mutable-world tick and is
  // already reflected by a new registry reference from AssetBrowserContext.
  [registry]);

  const tabName = draft?.name || null;
  useEffect(() => {
    if (api && tabName) api.setTitle?.(tabName);
  }, [api, tabName]);

  const selectParticle = useCallback((id) => {
    if (id !== particleId) setParticleEditorAssetId(id);
  }, [particleId]);

  const onCreate = useCallback(async () => {
    if (!(await allowAssetChange('particleEditor'))) return;
    try {
      setStatus('Creating particle system…');
      const result = await createNewParticle({ name: 'New Particle System' });
      setParticleEditorAssetId(result.asset.id, { force: true });
    } catch (err) {
      notify(err.message || 'Create failed');
    }
  }, [createNewParticle, notify, setStatus]);

  const onDuplicate = useCallback(async () => {
    if (!particleId || !baseline) return;
    if (!(await allowAssetChange('particleEditor'))) return;
    try {
      setStatus('Duplicating particle system…');
      const result = await duplicateParticle(particleId);
      setParticleEditorAssetId(result.asset.id, { force: true });
    } catch (err) {
      notify(err.message || 'Duplicate failed');
    }
  }, [particleId, baseline, duplicateParticle, notify, setStatus]);

  // The current draft, unsaved edits included, becomes a new particle system; the open one stays as last saved.
  const onSaveAs = useCallback(async () => {
    if (!draft) return;
    const name = await promptSaveAsName(prompt, { kindLabel: 'Particle System', currentName: draft.name });
    if (!name) return;
    try {
      setStatus('Saving particle system as…');
      const result = await createNewParticle(saveAsPayload(particleSystemDefinitionForDuplicate(draft), name));
      const latest = readLatestParticleOpenArt();
      if (latest?.definition && result?.asset?.id) {
        writeLatestParticleOpenArt({
          ...latest,
          particleId: result.asset.id,
          definition: result.definition || { ...draft, id: result.asset.id, name },
        });
      }
      // The unsaved edits are in the copy, so there is nothing to ask about.
      setParticleEditorAssetId(result.asset.id, { force: true });
    } catch (err) {
      notify(err.message || 'Save As failed');
    }
  }, [draft, prompt, createNewParticle, notify, setStatus]);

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
    <EditorActionBar
      label="Particle actions"
      className="bb-particle-editor__actions"
      groups={[
        {
          label: 'Particle draft',
          actions: [
            {
              label: 'Save',
              title: saving ? 'Saving…' : 'Save',
              primary: true,
              large: true,
              disabled: !dirty || saving || loading,
              onClick: () => { save().catch(() => {}); },
              icon: <IconSave width={20} height={20} />,
            },
            {
              label: SAVE_AS_LABEL,
              large: true,
              disabled: !draft || saving || loading,
              onClick: () => { void onSaveAs(); },
              icon: <IconSaveAs width={20} height={20} />,
            },
            {
              label: 'Undo',
              large: true,
              disabled: !canUndo || saving || loading,
              onClick: undo,
              icon: <IconUndo width={20} height={20} />,
            },
            {
              label: 'Redo',
              large: true,
              disabled: !canRedo || saving || loading,
              onClick: redo,
              icon: <IconRedo width={20} height={20} />,
            },
            {
              label: 'Cancel',
              disabled: !dirty || saving || loading,
              onClick: cancel,
              icon: <IconCancel />,
            },
          ],
        },
        {
          label: 'Create particle',
          actions: [
            {
              label: 'New',
              disabled: saving,
              onClick: () => { void onCreate(); },
              icon: <IconPlus />,
            },
            {
              label: 'Duplicate',
              disabled: !baseline || saving,
              onClick: () => { void onDuplicate(); },
              icon: <IconCopy />,
            },
          ],
        },
      ]}
    />
  );

  return (
    <div className="bb-dock-panel bb-dock-panel--particle-editor" ref={rootRef} tabIndex={-1}>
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
            showFloor,
            showPivot,
            showFog,
            showPostProcessing,
            worldFog: world?.scene?.fog ?? null,
            worldPostProcessing: world?.postProcessing ?? null,
            worldRenderer: world?.renderer ?? null,
            worldRevision: revision,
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
