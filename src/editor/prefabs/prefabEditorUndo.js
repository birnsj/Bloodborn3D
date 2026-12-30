/**
 * Combined Prefab Editor undo: owned-map HistoryStack plus Player draft edits.
 * Map commands stay on the owned-map session. Player edits (weaponAttach and
 * the rest of the Player block) are snapshots on this stack.
 */

export function createPrefabEditorUndoState() {
  return {
    undoOrder: [],
    redoOrder: [],
    playerUndo: [],
    playerRedo: [],
    socketUndo: [],
    socketRedo: [],
  };
}

export function resetPrefabEditorUndo(state) {
  state.undoOrder.length = 0;
  state.redoOrder.length = 0;
  state.playerUndo.length = 0;
  state.playerRedo.length = 0;
  state.socketUndo.length = 0;
  state.socketRedo.length = 0;
}

export function notePrefabMapEdit(state) {
  state.undoOrder.push('map');
  state.redoOrder.length = 0;
  state.playerRedo.length = 0;
  state.socketRedo.length = 0;
}

export function notePrefabPlayerEdit(state, before, after) {
  state.playerUndo.push({ before, after });
  state.undoOrder.push('player');
  state.redoOrder.length = 0;
  state.playerRedo.length = 0;
  state.socketRedo.length = 0;
}

export function notePrefabSocketEdit(state, before, after) {
  state.socketUndo.push({
    before: Array.isArray(before) ? before.map((s) => structuredClone(s)) : [],
    after: Array.isArray(after) ? after.map((s) => structuredClone(s)) : [],
  });
  state.undoOrder.push('sockets');
  state.redoOrder.length = 0;
  state.playerRedo.length = 0;
  state.socketRedo.length = 0;
}

export function prefabEditorCanUndo(state, mapCanUndo = false) {
  return state.undoOrder.length > 0 || Boolean(mapCanUndo);
}

export function prefabEditorCanRedo(state, mapCanRedo = false) {
  return state.redoOrder.length > 0 || Boolean(mapCanRedo);
}

/**
 * @returns {'map'|'player'|null}
 */
export function undoPrefabEditor(state, { undoMap, setPlayer, setSockets } = {}) {
  const kind = state.undoOrder.pop() || null;
  if (kind === 'player') {
    const entry = state.playerUndo.pop();
    if (!entry) return null;
    state.playerRedo.push(entry);
    state.redoOrder.push('player');
    setPlayer?.(entry.before ? structuredClone(entry.before) : null);
    return 'player';
  }
  if (kind === 'sockets') {
    const entry = state.socketUndo.pop();
    if (!entry) return null;
    state.socketRedo.push(entry);
    state.redoOrder.push('sockets');
    setSockets?.(entry.before.map((s) => structuredClone(s)));
    return 'sockets';
  }
  if (kind === 'map' || !kind) {
    undoMap?.();
    if (kind === 'map') state.redoOrder.push('map');
    return kind;
  }
  return null;
}

/**
 * @returns {'map'|'player'|null}
 */
export function redoPrefabEditor(state, { redoMap, setPlayer, setSockets } = {}) {
  const kind = state.redoOrder.pop() || null;
  if (kind === 'player') {
    const entry = state.playerRedo.pop();
    if (!entry) return null;
    state.playerUndo.push(entry);
    state.undoOrder.push('player');
    setPlayer?.(entry.after ? structuredClone(entry.after) : null);
    return 'player';
  }
  if (kind === 'sockets') {
    const entry = state.socketRedo.pop();
    if (!entry) return null;
    state.socketUndo.push(entry);
    state.undoOrder.push('sockets');
    setSockets?.(entry.after.map((s) => structuredClone(s)));
    return 'sockets';
  }
  if (kind === 'map' || !kind) {
    redoMap?.();
    if (kind === 'map') state.undoOrder.push('map');
    return kind;
  }
  return null;
}
