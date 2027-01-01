import { useCallback, useEffect, useRef, useState } from 'react';
import { HistoryStack } from '../history/HistoryStack.js';
import {
  clipDraftEquals,
  clipDraftSnapshot,
  createClipDraftCommand,
} from '../history/animationClipCommands.js';
import { cloneAnimationClipDoc } from '../../animation/weaponClipKeys.js';

/**
 * Motion Shop clip draft with Undo/Redo. Disk writes stay on Save.
 */
export function useAnimationClipDraft(loadedDoc) {
  const [draftDoc, setDraftDoc] = useState(null);
  const [savedDoc, setSavedDoc] = useState(null);
  const [historyFlags, setHistoryFlags] = useState({ canUndo: false, canRedo: false });
  const draftRef = useRef(null);
  const dirtyRef = useRef(false);
  const draftIdRef = useRef(null);
  const historyRef = useRef(null);

  const getHistory = useCallback(() => {
    if (!historyRef.current) {
      historyRef.current = new HistoryStack({
        limit: 100,
        onChange: (stack) => setHistoryFlags({
          canUndo: stack.canUndo,
          canRedo: stack.canRedo,
        }),
      });
    }
    return historyRef.current;
  }, []);

  const setDraft = useCallback((doc) => {
    draftRef.current = doc;
    setDraftDoc(doc);
  }, []);

  const loadedId = loadedDoc?.id || null;
  const loadedStamp = loadedDoc?.updatedAt || 0;
  const loadedRef = useRef(loadedDoc);

  useEffect(() => {
    loadedRef.current = loadedDoc;
  }, [loadedDoc]);

  useEffect(() => {
    draftIdRef.current = draftDoc?.id || null;
  }, [draftDoc]);

  useEffect(() => {
    if (dirtyRef.current && draftIdRef.current && draftIdRef.current === loadedId) {
      return;
    }
    const next = cloneAnimationClipDoc(loadedRef.current);
    setSavedDoc(cloneAnimationClipDoc(loadedRef.current));
    getHistory().clear();
    setDraft(next);
  }, [loadedId, loadedStamp, getHistory, setDraft]);

  const commitDraft = useCallback((nextDoc) => {
    const current = draftRef.current;
    if (!current || !nextDoc) return;
    const before = clipDraftSnapshot(current);
    const after = clipDraftSnapshot(nextDoc);
    if (clipDraftEquals(before, after)) return;
    const host = {
      getDoc: () => draftRef.current,
      setDoc: (doc) => setDraft(doc),
    };
    getHistory().execute(createClipDraftCommand(host, before, after));
  }, [getHistory, setDraft]);

  const undo = useCallback(() => {
    getHistory().undo();
  }, [getHistory]);

  const redo = useCallback(() => {
    getHistory().redo();
  }, [getHistory]);

  const markSaved = useCallback((doc) => {
    setSavedDoc(cloneAnimationClipDoc(doc));
  }, []);

  const discard = useCallback(() => {
    const next = cloneAnimationClipDoc(savedDoc);
    getHistory().clear();
    setDraft(next);
  }, [getHistory, savedDoc, setDraft]);

  const dirty = Boolean(
    draftDoc
    && savedDoc
    && !clipDraftEquals(clipDraftSnapshot(draftDoc), clipDraftSnapshot(savedDoc)),
  );

  useEffect(() => {
    dirtyRef.current = dirty;
  }, [dirty]);

  return {
    draftDoc,
    dirty,
    canUndo: historyFlags.canUndo,
    canRedo: historyFlags.canRedo,
    commitDraft,
    undo,
    redo,
    markSaved,
    discard,
  };
}
