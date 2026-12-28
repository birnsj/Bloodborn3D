import { useCallback, useEffect, useRef, useState } from 'react';
import { useAssetBrowser } from '../assets/AssetBrowserContext.jsx';
import { useEditorDialogs } from '../../ui/dialogs/EditorDialogContext.jsx';
import { registerSaveAllModule } from '../saveAllRegistry.js';
import {
  applyInstanceEdit,
  isMaterialInstance,
  listOverrides,
  parentProblem,
  rebaseInstanceDraft,
  resetAllOverrides,
  resetOverride,
  resolveMaterialInstance,
} from '../../materials/materialInstance.js';
import {
  cloneMaterialDraft,
  isMaterialDraftDirty,
  materialDraftFingerprint,
  materialDraftToSavePayload,
} from './materialDraft.js';
import { useDraftUndo } from '../useDraftUndo.js';
import { useAdoptExternalAssetName } from '../assets/useAdoptExternalAssetName.js';

const sameMaterialDraft = (a, b) => materialDraftFingerprint(a) === materialDraftFingerprint(b);

/**
 * Draft copy of one material. Edits stay local until Save; Cancel restores the
 * saved baseline. Numeric scrubs push one entry onto a draft-local undo stack
 * (the level HistoryStack is not used for material assets).
 *
 * An instance is edited as its effective values (own overrides over the parent's). Form edits are
 * turned back into overrides, and the saved asset keeps only those.
 */
export function useMaterialDraft(materialId) {
  const { getMaterialDefinition, saveMaterialDefinition, notify, setStatus } = useAssetBrowser();
  const { confirm } = useEditorDialogs();

  const [baseline, setBaseline] = useState(null);
  const [draft, setDraft] = useState(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  // Raw definition of the parent when the open material is an instance (null otherwise).
  const [parent, setParent] = useState(null);
  const parentRef = useRef(null);

  const loadTokenRef = useRef(0);
  const history = useDraftUndo({ isSame: sameMaterialDraft });
  const {
    clear: clearHistory, push: pushHistory, beginGesture: beginHistory, commitGesture: commitHistory,
    cancelGesture: cancelHistory, undo: undoHistory, redo: redoHistory,
  } = history;
  const draftRef = useRef(draft);
  const dirty = isMaterialDraftDirty(baseline, draft);
  useAdoptExternalAssetName(materialId, dirty, (name) => {
    setBaseline((prev) => (prev ? { ...prev, name } : prev));
    setDraft((prev) => (prev ? { ...prev, name } : prev));
  });
  const dirtyRef = useRef(dirty);
  const saveRef = useRef(null);
  const loadedIdRef = useRef('');

  useEffect(() => {
    draftRef.current = draft;
    dirtyRef.current = dirty;
  });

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
      loadedIdRef.current = '';
      return undefined;
    }
    // A registry refresh re-runs this; it must not replace unsaved edits.
    if (dirtyRef.current && loadedIdRef.current === materialId) return undefined;
    const token = ++loadTokenRef.current;
    setLoading(true);
    (async () => {
      const raw = await getMaterialDefinition(materialId);
      const parentDef = isMaterialInstance(raw) ? await getMaterialDefinition(raw.parentId) : null;
      return { raw, parentDef };
    })().then(({ raw, parentDef }) => {
      if (token !== loadTokenRef.current) return;
      parentRef.current = parentDef;
      setParent(parentDef);
      const def = resolveMaterialInstance(raw, parentDef).definition;
      setBaseline(cloneMaterialDraft(def));
      setDraft(cloneMaterialDraft(def));
      loadedIdRef.current = materialId;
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
    if (!payload) throw new Error('Could not save the material');
    setSaving(true);
    try {
      const saved = resolveMaterialInstance(
        await saveMaterialDefinition(draft.id, payload),
        parentRef.current,
      ).definition;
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
    beginHistory(draftRef.current);
  }, [beginHistory]);

  const commitGesture = useCallback(() => {
    commitHistory(draftRef.current);
  }, [commitHistory]);

  const cancelGesture = useCallback(() => {
    const before = cancelHistory();
    if (before) setDraft(cloneMaterialDraft(before));
  }, [cancelHistory]);

  const undo = useCallback(() => {
    if (!draftRef.current) return;
    const before = undoHistory(draftRef.current);
    if (!before) return;
    setDraft(cloneMaterialDraft(before));
    setStatus('Material edit undone');
  }, [setStatus, undoHistory]);

  const redo = useCallback(() => {
    if (!draftRef.current) return;
    const next = redoHistory(draftRef.current);
    if (!next) return;
    setDraft(cloneMaterialDraft(next));
    setStatus('Material edit redone');
  }, [setStatus, redoHistory]);

  // Used after the PBR generator applies maps: the saved asset becomes the new baseline.
  const adoptSaved = useCallback((saved) => {
    const def = resolveMaterialInstance(saved, parentRef.current).definition;
    setBaseline(cloneMaterialDraft(def));
    setDraft(cloneMaterialDraft(def));
    clearHistory();
  }, [clearHistory]);

  // Discards draft edits in favour of the saved baseline without touching history.
  const resetToBaseline = useCallback(() => {
    if (baseline) setDraft(cloneMaterialDraft(baseline));
  }, [baseline]);

  // Form edits on an instance become overrides; a standalone draft is set as given.
  const setDraftEdited = useCallback((next) => {
    const prev = draftRef.current;
    const value = typeof next === 'function' ? next(prev) : next;
    const edited = prev && value && isMaterialInstance(prev)
      ? applyInstanceEdit(prev, value, parentRef.current)
      : value;
    // Gesture commit reads this ref in the same event as the live edit.
    draftRef.current = edited;
    setDraft(edited);
  }, []);

  const resetFieldOverride = useCallback((key) => {
    const before = draftRef.current;
    if (!before || !isMaterialInstance(before)) return;
    pushHistory(before);
    setDraft(rebaseInstanceDraft(resetOverride(before, key), parentRef.current));
  }, [pushHistory]);

  const resetAllFieldOverrides = useCallback(() => {
    const before = draftRef.current;
    if (!before || !isMaterialInstance(before)) return;
    pushHistory(before);
    setDraft(rebaseInstanceDraft(resetAllOverrides(before), parentRef.current));
  }, [pushHistory]);

  // Turns the saved standalone material into an instance of parentDef (same id, so users keep working).
  const convertToInstance = useCallback(async (parentDef, overrides) => {
    const current = draftRef.current;
    if (!current?.id || !parentDef?.id || isMaterialInstance(current)) return;
    setSaving(true);
    try {
      const saved = await saveMaterialDefinition(current.id, { parentId: parentDef.id, overrides });
      parentRef.current = parentDef;
      setParent(parentDef);
      const effective = resolveMaterialInstance(saved, parentDef).definition;
      setBaseline(cloneMaterialDraft(effective));
      setDraft(cloneMaterialDraft(effective));
      clearHistory();
      setStatus(`Converted ${saved.name} to an instance of ${parentDef.name}.`);
    } catch (err) {
      notify(err.message || 'Convert failed');
      throw err;
    } finally {
      setSaving(false);
    }
  }, [saveMaterialDefinition, clearHistory, notify, setStatus]);

  const instance = isMaterialInstance(draft)
    ? {
      parent,
      parentId: draft.parentId,
      problem: parentProblem(draft, parent),
      overrides: listOverrides(draft, parent),
      resetOverride: resetFieldOverride,
      resetAll: resetAllFieldOverrides,
    }
    : null;

  return {
    baseline,
    draft,
    setDraft: setDraftEdited,
    instance,
    convertToInstance,
    loading,
    saving,
    dirty,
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
    adoptSaved,
    resetToBaseline,
  };
}
