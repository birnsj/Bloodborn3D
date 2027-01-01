import { useCallback, useEffect, useRef, useState } from 'react';
import { DEFAULT_CONTROLLER_ASSET_ID } from '../../assets/playControllerAssets.js';
import { useDraftUndo } from '../useDraftUndo.js';
import { registerUnsavedProbe } from '../persistence/unsavedWork.js';
import {
  applyControllerDraftPatch,
  cloneControllerDraft,
  controllerDraftEquals,
  controllerDraftSnapshot,
} from './controllerDraft.js';

const sameSnapshot = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/**
 * Avatars Controller draft. Play and pawn edits stay local until Save.
 * A dirty draft survives registry refresh. Disk writes stay on Save.
 */
export function useControllerDraft({
  controllerId,
  getControllerDefinition,
  saveControllerDefinition,
  refreshRegistry,
  registry,
  alert,
  setStatus,
}) {
  const id = controllerId || DEFAULT_CONTROLLER_ASSET_ID;
  const [draftDoc, setDraftDoc] = useState(null);
  const [savedDoc, setSavedDoc] = useState(null);
  const draftRef = useRef(null);
  const savedRef = useRef(null);
  const dirtyRef = useRef(false);
  const loadedIdRef = useRef('');
  const loadTokenRef = useRef(0);
  const getRef = useRef(getControllerDefinition);
  const saveRef = useRef(saveControllerDefinition);
  const refreshRef = useRef(refreshRegistry);
  const alertRef = useRef(alert);
  const statusRef = useRef(setStatus);
  useEffect(() => {
    getRef.current = getControllerDefinition;
    saveRef.current = saveControllerDefinition;
    refreshRef.current = refreshRegistry;
    alertRef.current = alert;
    statusRef.current = setStatus;
  });
  const history = useDraftUndo({ isSame: sameSnapshot });
  const {
    clear: clearHistory,
    push: pushHistory,
    beginGesture: beginHistory,
    commitGesture: commitHistory,
    cancelGesture: cancelHistory,
    undo: undoHistory,
    redo: redoHistory,
  } = history;

  const setDraft = useCallback((doc) => {
    const next = cloneControllerDraft(doc);
    draftRef.current = next;
    setDraftDoc(next);
  }, []);

  const setSaved = useCallback((doc) => {
    const next = cloneControllerDraft(doc);
    savedRef.current = next;
    setSavedDoc(next);
  }, []);

  const dirty = Boolean(
    draftDoc
    && savedDoc
    && !controllerDraftEquals(draftDoc, savedDoc),
  );

  useEffect(() => {
    dirtyRef.current = dirty;
  }, [dirty]);

  useEffect(() => registerUnsavedProbe(() => dirtyRef.current), []);

  useEffect(() => {
    let cancelled = false;
    loadTokenRef.current += 1;
    const token = loadTokenRef.current;
    if (dirtyRef.current && loadedIdRef.current === id) return undefined;
    void (async () => {
      try {
        const def = await getRef.current?.(id);
        if (cancelled || token !== loadTokenRef.current) return;
        const next = cloneControllerDraft(def);
        setSaved(next);
        setDraft(next);
        clearHistory();
        loadedIdRef.current = next?.id || id;
      } catch {
        if (!cancelled && token === loadTokenRef.current) {
          setSaved(null);
          setDraft(null);
          clearHistory();
          loadedIdRef.current = '';
        }
      }
    })();
    return () => { cancelled = true; };
  }, [id, registry, clearHistory, setDraft, setSaved]);

  const previewPatch = useCallback((patch) => {
    const current = draftRef.current;
    if (!current) return;
    setDraft(applyControllerDraftPatch(current, patch));
  }, [setDraft]);

  const commitPatch = useCallback((patch) => {
    const current = draftRef.current;
    if (!current) return;
    const next = applyControllerDraftPatch(current, patch);
    if (controllerDraftEquals(current, next)) return;
    pushHistory(controllerDraftSnapshot(current));
    setDraft(next);
  }, [pushHistory, setDraft]);

  const beginGesture = useCallback(() => {
    beginHistory(controllerDraftSnapshot(draftRef.current));
  }, [beginHistory]);

  const commitGesture = useCallback(() => {
    commitHistory(controllerDraftSnapshot(draftRef.current));
  }, [commitHistory]);

  const cancelGesture = useCallback(() => {
    const before = cancelHistory();
    if (!before || !draftRef.current) return;
    setDraft(applyControllerDraftPatch(draftRef.current, before));
  }, [cancelHistory, setDraft]);

  const undo = useCallback(() => {
    const current = controllerDraftSnapshot(draftRef.current);
    const before = undoHistory(current);
    if (!before || !draftRef.current) return;
    setDraft(applyControllerDraftPatch(draftRef.current, before));
  }, [setDraft, undoHistory]);

  const redo = useCallback(() => {
    const current = controllerDraftSnapshot(draftRef.current);
    const next = redoHistory(current);
    if (!next || !draftRef.current) return;
    setDraft(applyControllerDraftPatch(draftRef.current, next));
  }, [redoHistory, setDraft]);

  const save = useCallback(async () => {
    const current = draftRef.current;
    if (!current?.id || !saveRef.current) return null;
    const result = await saveRef.current(current.id, {
      play: current.play,
      pawn: current.pawn,
    });
    const saved = cloneControllerDraft(result?.definition || current);
    setSaved(saved);
    setDraft(saved);
    clearHistory();
    loadedIdRef.current = saved.id;
    await refreshRef.current?.();
    statusRef.current?.(`Saved ${saved.name || 'Controller'}.`);
    return saved;
  }, [clearHistory, setDraft, setSaved]);

  const discard = useCallback(() => {
    const saved = savedRef.current;
    clearHistory();
    setDraft(saved);
    dirtyRef.current = false;
  }, [clearHistory, setDraft]);

  const adoptSavedMeta = useCallback((definition) => {
    if (!definition) return;
    const name = definition.name;
    if (savedRef.current) setSaved({ ...savedRef.current, name, updatedAt: definition.updatedAt });
    if (draftRef.current) setDraft({ ...draftRef.current, name, updatedAt: definition.updatedAt });
  }, [setDraft, setSaved]);

  const saveOrAlert = useCallback(async () => {
    try {
      return await save();
    } catch (err) {
      await alertRef.current?.(`Could not save controller: ${err.message || String(err)}`);
      throw err;
    }
  }, [save]);

  return {
    draftDoc,
    savedDoc,
    dirty,
    canUndo: history.canUndo,
    canRedo: history.canRedo,
    previewPatch,
    commitPatch,
    beginGesture,
    commitGesture,
    cancelGesture,
    undo,
    redo,
    save: saveOrAlert,
    discard,
    adoptSavedMeta,
  };
}
