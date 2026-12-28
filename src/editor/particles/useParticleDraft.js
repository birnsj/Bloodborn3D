import { useCallback, useEffect, useRef, useState } from 'react';
import {
  isParticleSystemDraftDirty,
  normalizeParticleSystemDefinition,
  particleSystemDraftFingerprint,
} from '../../particles/ParticleSystemDefinition.js';
import { useAssetBrowser } from '../assets/AssetBrowserContext.jsx';
import { useEditorDialogs } from '../../ui/dialogs/EditorDialogContext.jsx';
import { registerSaveAllModule } from '../saveAllRegistry.js';
import {
  fitLatestParticleOpenArtToImage,
  fitLatestParticleOpenArtToRegistry,
  resolveLatestParticleOpenArt,
  shouldRestoreLatestParticleOpenArt,
  writeLatestParticleOpenArt,
  dismissLatestParticleOpenArt,
} from './particleOpenArtLatest.js';
import { useDraftUndo } from '../useDraftUndo.js';
import { useAdoptExternalAssetName } from '../assets/useAdoptExternalAssetName.js';

const sameParticleDraft = (a, b) => (
  particleSystemDraftFingerprint(a) === particleSystemDraftFingerprint(b)
);

function cloneParticleDraft(def) {
  return def ? normalizeParticleSystemDefinition(def) : null;
}

function particleDraftToSavePayload(draft) {
  if (!draft?.id) return null;
  const n = normalizeParticleSystemDefinition(draft);
  const {
    id: _id,
    createdAt: _c,
    schemaVersion: _s,
    type: _t,
    ...rest
  } = n;
  return { ...rest, name: n.name, updatedAt: Date.now() };
}

/**
 * Draft copy of one particle system. Edits stay local until Save; Cancel restores
 * the saved baseline. Numeric scrubs push one entry onto a draft-local undo stack.
 */
export function useParticleDraft(particleId) {
  const { getParticleDefinition, saveParticleDefinition, notify, setStatus, registry } = useAssetBrowser();
  const { confirm } = useEditorDialogs();

  const [baseline, setBaseline] = useState(null);
  const [draft, setDraft] = useState(null);
  const [saving, setSaving] = useState(false);
  const [failedId, setFailedId] = useState(null);

  const loadTokenRef = useRef(0);
  const history = useDraftUndo({ isSame: sameParticleDraft });
  const {
    clear: clearHistory, beginGesture: beginHistory, commitGesture: commitHistory,
    cancelGesture: cancelHistory, undo: undoHistory, redo: redoHistory,
  } = history;
  const draftRef = useRef(draft);
  const dirty = isParticleSystemDraftDirty(baseline, draft);
  useAdoptExternalAssetName(particleId, dirty, (name) => {
    setBaseline((prev) => (prev ? { ...prev, name } : prev));
    setDraft((prev) => (prev ? { ...prev, name } : prev));
  });
  const dirtyRef = useRef(dirty);
  const saveRef = useRef(null);
  // Keep load helpers in refs so registry/notify identity churn cannot reload and wipe AI edits.
  const getParticleDefinitionRef = useRef(getParticleDefinition);
  const notifyRef = useRef(notify);
  const registryRef = useRef(registry);
  const registryReady = Boolean(registry?.assets?.length);

  // Derived: waiting for the draft whose id matches the session (avoids setLoading in an effect).
  const loadFailed = Boolean(particleId) && failedId === particleId;
  const loading = Boolean(particleId) && !loadFailed && draft?.id !== particleId;

  useEffect(() => {
    draftRef.current = draft;
    dirtyRef.current = dirty;
    getParticleDefinitionRef.current = getParticleDefinition;
    notifyRef.current = notify;
    registryRef.current = registry;
  });

  const confirmDiscard = useCallback(async (actionLabel = 'Continue') => {
    if (!dirtyRef.current) return true;
    return confirm(
      `This particle system has unsaved changes. ${actionLabel} and discard them?`,
      {
        title: 'Unsaved particle system',
        confirmLabel: 'Discard',
        cancelLabel: 'Keep editing',
        tone: 'warning',
      },
    );
  }, [confirm]);

  useEffect(() => {
    if (!particleId) return undefined;
    const token = ++loadTokenRef.current;
    getParticleDefinitionRef.current(particleId).then(async (def) => {
      if (token !== loadTokenRef.current) return;
      if (!def) {
        setFailedId(particleId);
        return;
      }
      setBaseline(cloneParticleDraft(def));
      const latest = await fitLatestParticleOpenArtToImage(
        fitLatestParticleOpenArtToRegistry(
          resolveLatestParticleOpenArt(registryRef.current, def),
          registryRef.current,
        ),
        registryRef.current,
      );
      if (token !== loadTokenRef.current) return;
      const restored = shouldRestoreLatestParticleOpenArt(latest, def, registryRef.current)
        ? cloneParticleDraft(latest.definition)
        : null;
      setDraft(restored || cloneParticleDraft(def));
      clearHistory();
    }).catch((err) => {
      if (token !== loadTokenRef.current) return;
      setFailedId(particleId);
      notifyRef.current(err.message || 'Failed to load particle system');
    });
    return undefined;
    // Reload when the selected particle changes, or once when the registry first arrives
    // so Visual FX can recover the last OpenArt sheet. Later registry refreshes must not
    // wipe an in-progress generate.
  }, [particleId, clearHistory, registryReady]);

  const activeBaseline = particleId ? baseline : null;
  const activeDraft = particleId && draft?.id === particleId ? draft : null;
  const activeDirty = particleId && draft?.id === particleId ? dirty : false;

  const cancel = useCallback(() => {
    if (!baseline) return;
    setDraft(cloneParticleDraft(baseline));
    // Discarded art must not come back from the last-generate record on the next open.
    dismissLatestParticleOpenArt(baseline);
    clearHistory();
    setStatus('Particle system edits discarded.');
  }, [baseline, clearHistory, setStatus]);

  const save = useCallback(async () => {
    if (!draft?.id || !dirty) return;
    const payload = particleDraftToSavePayload(draft);
    if (!payload) throw new Error('Could not save the particle system');
    setSaving(true);
    try {
      const result = await saveParticleDefinition(draft.id, payload);
      const saved = cloneParticleDraft(result?.definition || result);
      setBaseline(saved);
      setDraft(saved);
      const latest = resolveLatestParticleOpenArt(registry, saved);
      if (latest?.particleId === saved?.id) {
        writeLatestParticleOpenArt({
          ...latest,
          particleId: saved.id,
          definition: saved,
        });
      }
      clearHistory();
      setStatus(`Saved particle system ${saved?.name || draft.name}.`);
    } catch (err) {
      notify(err.message || 'Save failed');
      throw err;
    } finally {
      setSaving(false);
    }
  }, [draft, dirty, saveParticleDefinition, notify, setStatus, clearHistory, registry]);

  useEffect(() => {
    saveRef.current = save;
  });

  useEffect(() => registerSaveAllModule({
    id: 'particle-draft',
    label: 'Particle system',
    isDirty: () => dirtyRef.current,
    save: async () => {
      await saveRef.current?.();
    },
  }), []);

  // Writes the ref at once: a field's Undo button begins, changes and commits in one event.
  const setDraftEdited = useCallback((next) => {
    const value = typeof next === 'function' ? next(draftRef.current) : next;
    draftRef.current = value;
    setDraft(value);
  }, []);

  const beginGesture = useCallback(() => {
    beginHistory(draftRef.current);
  }, [beginHistory]);

  const commitGesture = useCallback((afterOverride = null) => {
    // AI / random apply pass the next draft explicitly.
    commitHistory(afterOverride || draftRef.current);
  }, [commitHistory]);

  const cancelGesture = useCallback(() => {
    const before = cancelHistory();
    if (before) setDraftEdited(cloneParticleDraft(before));
  }, [cancelHistory, setDraftEdited]);

  const undo = useCallback(() => {
    if (!draftRef.current) return;
    const before = undoHistory(draftRef.current);
    if (!before) return;
    setDraftEdited(cloneParticleDraft(before));
    setStatus('Particle system edit undone');
  }, [setStatus, undoHistory, setDraftEdited]);

  const redo = useCallback(() => {
    if (!draftRef.current) return;
    const next = redoHistory(draftRef.current);
    if (!next) return;
    setDraftEdited(cloneParticleDraft(next));
    setStatus('Particle system edit redone');
  }, [setStatus, redoHistory, setDraftEdited]);

  return {
    baseline: activeBaseline,
    draft: activeDraft,
    setDraft: setDraftEdited,
    loading,
    loadFailed,
    saving,
    dirty: activeDirty,
    canUndo: history.canUndo,
    canRedo: history.canRedo,
    confirmDiscard,
    cancel,
    save,
    undo,
    redo,
    beginGesture,
    commitGesture,
    cancelGesture,
  };
}
