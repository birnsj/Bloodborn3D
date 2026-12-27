import { useCallback, useRef, useState } from 'react';

const LIMIT = 50;

function clone(value) {
  return value == null ? value : structuredClone(value);
}

function same(a, b) {
  return JSON.stringify(a) === JSON.stringify(b);
}

/**
 * Draft-local undo stack for editors that keep edits until Save.
 * Slider drags call beginGesture / commitGesture so one drag is one step.
 *
 * @param {object} [options]
 * @param {(before: object, after: object) => boolean} [options.isSame] true when a gesture changed nothing
 */
export function useDraftUndo({ isSame = same } = {}) {
  const undoRef = useRef([]);
  const redoRef = useRef([]);
  const gestureRef = useRef(null);
  const [counts, setCounts] = useState({ undo: 0, redo: 0 });

  const sync = useCallback(() => {
    setCounts({ undo: undoRef.current.length, redo: redoRef.current.length });
  }, []);

  const clear = useCallback(() => {
    undoRef.current = [];
    redoRef.current = [];
    gestureRef.current = null;
    sync();
  }, [sync]);

  const push = useCallback((snapshot) => {
    if (snapshot == null || gestureRef.current != null) return;
    undoRef.current.push(clone(snapshot));
    if (undoRef.current.length > LIMIT) undoRef.current.shift();
    redoRef.current = [];
    sync();
  }, [sync]);

  const beginGesture = useCallback((snapshot) => {
    if (gestureRef.current != null || snapshot == null) return;
    gestureRef.current = clone(snapshot);
  }, []);

  const commitGesture = useCallback((current) => {
    const before = gestureRef.current;
    gestureRef.current = null;
    if (before == null || current == null || isSame(before, current)) return;
    undoRef.current.push(before);
    if (undoRef.current.length > LIMIT) undoRef.current.shift();
    redoRef.current = [];
    sync();
  }, [isSame, sync]);

  const cancelGesture = useCallback(() => {
    const before = gestureRef.current;
    gestureRef.current = null;
    return before == null ? null : clone(before);
  }, []);

  const undo = useCallback((current) => {
    const before = undoRef.current.pop();
    if (before == null) return null;
    if (current != null) redoRef.current.push(clone(current));
    gestureRef.current = null;
    sync();
    return clone(before);
  }, [sync]);

  const redo = useCallback((current) => {
    const next = redoRef.current.pop();
    if (next == null) return null;
    if (current != null) undoRef.current.push(clone(current));
    gestureRef.current = null;
    sync();
    return clone(next);
  }, [sync]);

  return {
    canUndo: counts.undo > 0,
    canRedo: counts.redo > 0,
    push,
    beginGesture,
    commitGesture,
    cancelGesture,
    undo,
    redo,
    clear,
  };
}
