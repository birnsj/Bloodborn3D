import { useCallback, useEffect, useRef } from 'react';
import {
  clonePrefabSockets,
  createPrefabSocket,
} from '../../prefabs/prefabSockets.js';

/**
 * Prefab Editor socket draft: add, rename, move, delete through the owned-map
 * HistoryStack so actor and socket edits share one undo order.
 */
export function usePrefabEditorSockets({
  sockets,
  setSockets,
  setSelectedSocketId,
  refreshUndoFlags,
  session,
  prompt,
}) {
  const socketsRef = useRef(sockets);
  useEffect(() => {
    socketsRef.current = sockets;
  }, [sockets]);

  const commitSockets = useCallback((next) => {
    const normalized = clonePrefabSockets(next);
    session?.commitSockets?.(normalized);
    setSockets(clonePrefabSockets(session?.world?.sockets || normalized));
    refreshUndoFlags?.();
  }, [refreshUndoFlags, session, setSockets]);

  const selectSocket = useCallback((id) => {
    setSelectedSocketId(id || null);
    if (id) session?.selectActor?.(null);
  }, [session, setSelectedSocketId]);

  const addSocket = useCallback((parentId = null) => {
    const created = createPrefabSocket({
      name: 'Socket',
      parentId: parentId || null,
    });
    commitSockets([...(socketsRef.current || []), created]);
    selectSocket(created.id);
    return created;
  }, [commitSockets, selectSocket]);

  const removeSocket = useCallback((id) => {
    if (!id) return;
    session?.removeSocket?.(id);
    setSockets(clonePrefabSockets(session?.world?.sockets || []));
    setSelectedSocketId((prev) => (prev === id ? null : prev));
    refreshUndoFlags?.();
  }, [refreshUndoFlags, session, setSelectedSocketId, setSockets]);

  const renameSocket = useCallback(async (id) => {
    const current = (socketsRef.current || []).find((socket) => socket.id === id);
    if (!current || !prompt) return;
    const name = await prompt('Socket name', {
      title: 'Rename',
      initialValue: current.name,
    });
    if (name == null || name === current.name) return;
    commitSockets((socketsRef.current || []).map((socket) => (
      socket.id === id ? { ...socket, name: String(name).trim() || socket.name } : socket
    )));
  }, [commitSockets, prompt]);

  const changeSocket = useCallback((next) => {
    if (!next?.id) return;
    commitSockets((socketsRef.current || []).map((socket) => (
      socket.id === next.id ? next : socket
    )));
  }, [commitSockets]);

  const commitSocketPose = useCallback((id, pose) => {
    if (!id || !pose) return;
    commitSockets((socketsRef.current || []).map((socket) => (
      socket.id === id ? { ...socket, ...pose, id: socket.id, name: socket.name, parentId: socket.parentId } : socket
    )));
  }, [commitSockets]);

  return {
    commitSockets,
    selectSocket,
    addSocket,
    removeSocket,
    renameSocket,
    changeSocket,
    commitSocketPose,
  };
}
