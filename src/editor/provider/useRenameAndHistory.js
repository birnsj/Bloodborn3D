import { useCallback } from 'react';
import { RenameActorCommand } from '../history/commands.js';

// Rename the primary selection, Undo and Redo. Moved verbatim out of EditorContext.jsx.
export function useRenameAndHistory({
  isEditorActorLocked,
  afterWorldMutation,
  executeCommand,
  autoCapturePrefabOverrides,
  world,
  mode,
  runtimeRef,
  bump,
  setStatus,
  worldRef,
  selectedRef,
  historyRef,
}) {
  const renameSelected = useCallback((name) => {
    if (!world || mode === 'play' || selectedRef.current.length === 0) return;
    const actorId = selectedRef.current[selectedRef.current.length - 1];
    const actor = world.getActor(actorId);
    if (isEditorActorLocked(actor)) {
      setStatus('Cannot rename: actor or authoring layer is locked.');
      return;
    }
    if (!actor || actor.name === name) return;
    executeCommand(
      new RenameActorCommand({
        world,
        actorId,
        before: actor.name,
        after: name,
      }),
      { resync: false },
    );
    autoCapturePrefabOverrides([actorId]);
    bump();
  }, [world, mode, executeCommand, bump, autoCapturePrefabOverrides, isEditorActorLocked, setStatus]);

  const undo = useCallback(() => {
    if (mode === 'play' || runtimeRef.current?.isPlayActive) return;
    const cmd = historyRef.current.undo();
    if (!cmd) return;
    afterWorldMutation({ selectIds: selectedRef.current.filter((id) => worldRef.current?.getActor(id)) });
    setStatus(`Undo: ${cmd.label || 'edit'}`);
  }, [mode, afterWorldMutation, setStatus]);

  const redo = useCallback(() => {
    if (mode === 'play' || runtimeRef.current?.isPlayActive) return;
    const cmd = historyRef.current.redo();
    if (!cmd) return;
    afterWorldMutation({});
    setStatus(`Redo: ${cmd.label || 'edit'}`);
  }, [mode, afterWorldMutation, setStatus]);

  return { renameSelected, undo, redo };
}
