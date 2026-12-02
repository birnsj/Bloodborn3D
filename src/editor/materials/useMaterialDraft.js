import { useCallback, useEffect, useRef, useState } from 'react';
import { useAssetBrowser } from '../assets/AssetBrowserContext.jsx';
import { useEditorDialogs } from '../../ui/dialogs/EditorDialogContext.jsx';
import { registerSaveAllModule } from '../saveAllRegistry.js';
import {
  cloneMaterialDraft,
  isMaterialDraftDirty,
  materialDraftFingerprint,
  materialDraftToSavePayload,
} from './materialDraft.js';

const UNDO_LIMIT = 50;

/**
 * Draft copy of one material. Edits stay local until Save; Cancel restores the
 * saved baseline. Numeric scrubs push one entry onto a draft-local undo stack
 * (the level HistoryStack is not used for material assets).
 */
export function useMaterialDraft(materialId) {
  const { getMaterialDefinition, saveMaterialDefinition, notify, setStatus } = useAssetBrowser();
  const { confirm } = useEditorDialogs();

  const [baseline, setBaseline] = useState(null);
  const [draft, setDraft] = useState(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [historyCounts, setHistoryCounts] = useState({ undo: 0, redo: 0 });

  const loadTokenRef = useRef(0);
  const gestureBeforeRef = useRef(null);
  const undoRef = useRef([]);
  const redoRef = useRef([]);
  const draftRef = useRef(draft);
  const dirty = isMaterialDraftDirty(baseline, draft);
  const dirtyRef = useRef(dirty);
  const saveRef = useRef(null);

  useEffect(() => {
    draftRef.current = draft;
    dirtyRef.current = dirty;
  });

  const syncHistoryCounts = useCallback(() => {
    setHistoryCounts({ undo: undoRef.current.length, redo: redoRef.current.length });
  }, []);

  const clearHistory = useCallback(() => {
    undoRef.current = [];
    redoRef.current = [];
    gestureBeforeRef.current = null;
    syncHistoryCounts();
  }, [syncHistoryCounts]);

  const confirmDiscard = useCallback(async (actionLabel = 'Continue') => {
    if (!dirtyRef.current) return true;
    return confirm(
      `This material has unsaved changes. ${actionLabel} and discard them?`,
      {
        title: 'Unsaved material',
        confirmLabel: 'Discard',
        cancelLabel: 'Keep editing',
        tone: 'warning',
      },
    );
  }, [confirm]);

  useEffect(() => {
    if (!materialId) {
      setBaseline(null);
      setDraft(null);
      return undefined;
    }
    const token = ++loadTokenRef.current;
    setLoading(true);
    getMaterialDefinition(materialId).then((def) => {
      if (token !== loadTokenRef.current) return;
      setBaseline(cloneMaterialDraft(def));
      setDraft(cloneMaterialDraft(def));
      clearHistory();
      setLoading(false);
    }).catch((err) => {
      if (token !== loadTokenRef.current) return;
      setLoading(false);
      notify(err.message || 'Failed to load material');
    });
    return undefined;
  }, [materialId, getMaterialDefinition, notify, clearHistory]);

  const cancel = useCallback(() => {
    if (!baseline) return;
    setDraft(cloneMaterialDraft(baseline));
    clearHistory();
    setStatus('Material edits discarded.');
  }, [baseline, clearHistory, setStatus]);

  const save = useCallback(async () => {
    if (!draft?.id || !dirty) return;
    const payload = materialDraftToSavePayload(draft);
    if (!payload) return;
    setSaving(true);
    try {
      const saved = await saveMaterialDefinition(draft.id, payload);
      setBaseline(cloneMaterialDraft(saved));
      setDraft(cloneMaterialDraft(saved));
      clearHistory();
      setStatus(`Saved material ${saved.name}.`);
    } catch (err) {
      notify(err.message || 'Save failed');
      throw err;
    } finally {
      setSaving(false);
    }
  }, [draft, dirty, saveMaterialDefinition, notify, setStatus, clearHistory]);

  useEffect(() => {
    saveRef.current = save;
  });

  // File → Save All picks up this draft as a content module.
  useEffect(() => registerSaveAllModule({
    id: 'material-draft',
    label: 'Material',
    isDirty: () => dirtyRef.current,
    save: async () => {
      await saveRef.current?.();
    },
  }), []);

  const beginGesture = useCallback(() => {
    if (gestureBeforeRef.current || !draftRef.current) return;
    gestureBeforeRef.current = cloneMaterialDraft(draftRef.current);
  }, []);

  const commitGesture = useCallback(() => {
    const before = gestureBeforeRef.current;
    gestureBeforeRef.current = null;
    const after = draftRef.current;
    if (!before || !after) return;
    if (materialDraftFingerprint(before) === materialDraftFingerprint(after)) return;
    undoRef.current.push(before);
    if (undoRef.current.length > UNDO_LIMIT) undoRef.current.shift();
    redoRef.current = [];
    syncHistoryCounts();
  }, [syncHistoryCounts]);

  const cancelGesture = useCallback(() => {
    const before = gestureBeforeRef.current;
    gestureBeforeRef.current = null;
    if (!before) return;
    setDraft(cloneMaterialDraft(before));
  }, []);

  const undo = useCallback(() => {
    const before = undoRef.current.pop();
    if (!before || !draftRef.current) return;
    redoRef.current.push(cloneMaterialDraft(draftRef.current));
    setDraft(cloneMaterialDraft(before));
    syncHistoryCounts();
    setStatus('Material edit undone');
  }, [setStatus, syncHistoryCounts]);

  const redo = useCallback(() => {
    const next = redoRef.current.pop();
    if (!next || !draftRef.current) return;
    undoRef.current.push(cloneMaterialDraft(draftRef.current));
    setDraft(cloneMaterialDraft(next));
    syncHistoryCounts();
    setStatus('Material edit redone');
  }, [setStatus, syncHistoryCounts]);

  // Used after the PBR generator applies maps: the saved asset becomes the new baseline.
  const adoptSaved = useCallback((saved) => {
    setBaseline(cloneMaterialDraft(saved));
    setDraft(cloneMaterialDraft(saved));
    clearHistory();
  }, [clearHistory]);

  // Discards draft edits in favour of the saved baseline without touching history.
  const resetToBaseline = useCallback(() => {
    if (baseline) setDraft(cloneMaterialDraft(baseline));
  }, [baseline]);

  return {
    baseline,
    draft,
    setDraft,
    loading,
    saving,
    dirty,
    canUndo: historyCounts.undo > 0,
    canRedo: historyCounts.redo > 0,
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
  };
}
