import { useCallback } from 'react';
import { isEditorActorLocked as checkEditorActorLocked, isActiveAuthoringLayerLocked, partitionEditableActorIds, lockedLayerFeedback } from '../authoringLayerGuards.js';
import { cutterConvexConflictMessage } from '../../rules/convexBrushRules.js';

// Subtraction / convex-conflict reports and the authoring-layer lock guards. Moved verbatim out of
// EditorContext.jsx.
export function useEditLockGuards({
  mode,
  layerUiRef,
  setStatus,
  notify,
  worldRef,
  selectedRef,
}) {
  /** Reject edits that would exceed carve complexity. Does not touch history. */
  const rejectSubtractIfTooComplex = useCallback((check) => {
    if (!check || check.ok) return false;
    notify(check.message, { title: 'Subtraction Too Complex' });
    return true;
  }, [notify]);

  /** Report unsupported cutter ∩ ConvexBrush intersections (non-blocking). */
  const reportCutterConvexConflicts = useCallback(() => {
    const message = cutterConvexConflictMessage(worldRef.current);
    if (message) {
      notify(message, { title: 'ConvexBrush / Cutter' });
      return true;
    }
    return false;
  }, [notify]);

  /** Actor lock including editor-only authoring-layer lock (edit mode only). */
  const isEditorActorLocked = useCallback((actor) => (
    checkEditorActorLocked(actor, worldRef.current, layerUiRef.current, {
      playMode: mode === 'play',
    })
  ), [mode]);

  const rejectIfActiveLayerLocked = useCallback((action = 'create') => {
    if (!isActiveAuthoringLayerLocked(worldRef.current, layerUiRef.current, {
      playMode: mode === 'play',
    })) {
      return false;
    }
    setStatus(`Cannot ${action}: the Active authoring layer is locked. Unlock it in the Layers panel.`);
    return true;
  }, [mode, setStatus]);

  /** Editable subset of selection; status feedback when anything is blocked. */
  const takeEditableSelection = useCallback((action = 'edit') => {
    const ids = selectedRef.current;
    const { editable, blocked } = partitionEditableActorIds(
      ids,
      worldRef.current,
      layerUiRef.current,
      { playMode: mode === 'play' },
    );
    const msg = lockedLayerFeedback(blocked.length, ids.length, action);
    if (msg) setStatus(msg);
    return editable;
  }, [mode, setStatus]);

  return { rejectSubtractIfTooComplex, reportCutterConvexConflicts, isEditorActorLocked, rejectIfActiveLayerLocked, takeEditableSelection };
}
