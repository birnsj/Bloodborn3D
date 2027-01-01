/**
 * Combined Prefab Editor undo: owned-map HistoryStack plus draft snapshots
 * for Player, Enemy, Weapon, and Health. Map commands stay on the owned-map session.
 */

function cloneBlock(value) {
  return value == null ? null : structuredClone(value);
}

function clearRedo(state) {
  state.redoOrder.length = 0;
  state.playerRedo.length = 0;
  state.enemyRedo.length = 0;
  state.socketRedo.length = 0;
  state.weaponRedo.length = 0;
  state.healthRedo.length = 0;
}

export function createPrefabEditorUndoState() {
  return {
    undoOrder: [],
    redoOrder: [],
    playerUndo: [],
    playerRedo: [],
    enemyUndo: [],
    enemyRedo: [],
    socketUndo: [],
    socketRedo: [],
    weaponUndo: [],
    weaponRedo: [],
    healthUndo: [],
    healthRedo: [],
  };
}

export function resetPrefabEditorUndo(state) {
  state.undoOrder.length = 0;
  state.playerUndo.length = 0;
  state.enemyUndo.length = 0;
  state.socketUndo.length = 0;
  state.weaponUndo.length = 0;
  state.healthUndo.length = 0;
  clearRedo(state);
}

export function notePrefabMapEdit(state) {
  state.undoOrder.push('map');
  clearRedo(state);
}

export function notePrefabPlayerEdit(state, before, after) {
  state.playerUndo.push({ before: cloneBlock(before), after: cloneBlock(after) });
  state.undoOrder.push('player');
  clearRedo(state);
}

export function notePrefabEnemyEdit(state, before, after) {
  state.enemyUndo.push({ before: cloneBlock(before), after: cloneBlock(after) });
  state.undoOrder.push('enemy');
  clearRedo(state);
}

export function notePrefabWeaponEdit(state, before, after) {
  state.weaponUndo.push({ before: cloneBlock(before), after: cloneBlock(after) });
  state.undoOrder.push('weapon');
  clearRedo(state);
}

export function notePrefabHealthEdit(state, before, after) {
  state.healthUndo.push({ before: cloneBlock(before), after: cloneBlock(after) });
  state.undoOrder.push('health');
  clearRedo(state);
}

export function notePrefabSocketEdit(state, before, after) {
  state.socketUndo.push({
    before: Array.isArray(before) ? before.map((s) => structuredClone(s)) : [],
    after: Array.isArray(after) ? after.map((s) => structuredClone(s)) : [],
  });
  state.undoOrder.push('sockets');
  clearRedo(state);
}

export function prefabEditorCanUndo(state, mapCanUndo = false) {
  return state.undoOrder.length > 0 || Boolean(mapCanUndo);
}

export function prefabEditorCanRedo(state, mapCanRedo = false) {
  return state.redoOrder.length > 0 || Boolean(mapCanRedo);
}

function undoDraftKind(state, kind, undoKey, redoKey, apply) {
  const entry = state[undoKey].pop();
  if (!entry) return null;
  state[redoKey].push(entry);
  state.redoOrder.push(kind);
  apply?.(cloneBlock(entry.before));
  return kind;
}

function redoDraftKind(state, kind, undoKey, redoKey, apply) {
  const entry = state[redoKey].pop();
  if (!entry) return null;
  state[undoKey].push(entry);
  state.undoOrder.push(kind);
  apply?.(cloneBlock(entry.after));
  return kind;
}

/**
 * @returns {'map'|'player'|'sockets'|'weapon'|'health'|null}
 */
export function undoPrefabEditor(state, {
  undoMap,
  setPlayer,
  setEnemy,
  setSockets,
  setWeapon,
  setHealth,
} = {}) {
  const kind = state.undoOrder.pop() || null;
  if (kind === 'player') {
    return undoDraftKind(state, 'player', 'playerUndo', 'playerRedo', setPlayer);
  }
  if (kind === 'enemy') {
    return undoDraftKind(state, 'enemy', 'enemyUndo', 'enemyRedo', setEnemy);
  }
  if (kind === 'weapon') {
    return undoDraftKind(state, 'weapon', 'weaponUndo', 'weaponRedo', setWeapon);
  }
  if (kind === 'health') {
    return undoDraftKind(state, 'health', 'healthUndo', 'healthRedo', setHealth);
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
 * @returns {'map'|'player'|'sockets'|'weapon'|'health'|null}
 */
export function redoPrefabEditor(state, {
  redoMap,
  setPlayer,
  setEnemy,
  setSockets,
  setWeapon,
  setHealth,
} = {}) {
  const kind = state.redoOrder.pop() || null;
  if (kind === 'player') {
    return redoDraftKind(state, 'player', 'playerUndo', 'playerRedo', setPlayer);
  }
  if (kind === 'enemy') {
    return redoDraftKind(state, 'enemy', 'enemyUndo', 'enemyRedo', setEnemy);
  }
  if (kind === 'weapon') {
    return redoDraftKind(state, 'weapon', 'weaponUndo', 'weaponRedo', setWeapon);
  }
  if (kind === 'health') {
    return redoDraftKind(state, 'health', 'healthUndo', 'healthRedo', setHealth);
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
