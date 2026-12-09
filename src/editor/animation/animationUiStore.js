/**
 * Selection for Animation workspace.
 * Target character id is remembered like Sky Box (localStorage + in-memory),
 * so leaving Animation and coming back (or reloading) keeps the last pick.
 * Clip selection stays session-only in memory.
 */

const TARGET_STORAGE_KEY = 'bloodbound.editor.animationTargetCharacter.v1';
const LISTENERS = new Set();

function readStoredTargetId() {
  try {
    const raw = localStorage.getItem(TARGET_STORAGE_KEY);
    const id = typeof raw === 'string' ? raw.trim() : '';
    return id || null;
  } catch {
    return null;
  }
}

function writeStoredTargetId(id) {
  try {
    if (id) localStorage.setItem(TARGET_STORAGE_KEY, id);
    else localStorage.removeItem(TARGET_STORAGE_KEY);
  } catch {
    /* ignore */
  }
}

let state = {
  selectedId: null,
  targetCharacterId: readStoredTargetId(),
};

function emit() {
  for (const listener of LISTENERS) {
    try { listener(state); } catch { /* ignore */ }
  }
}

/** Stable snapshot for useSyncExternalStore — same object until a setter runs. */
export function getAnimationUiState() {
  return state;
}

export function setAnimationSelection(id) {
  const next = id || null;
  if (state.selectedId === next) return state;
  state = { ...state, selectedId: next };
  emit();
  return state;
}

export function setAnimationTargetCharacter(id) {
  const next = id || null;
  if (state.targetCharacterId === next) return state;
  state = { ...state, targetCharacterId: next };
  writeStoredTargetId(next);
  emit();
  return state;
}

export function subscribeAnimationUi(listener) {
  LISTENERS.add(listener);
  return () => LISTENERS.delete(listener);
}

/** Test helper: clear memory + storage without importing localStorage mocks everywhere. */
export function resetAnimationUiStoreForTests() {
  try { localStorage.removeItem(TARGET_STORAGE_KEY); } catch { /* ignore */ }
  state = { selectedId: null, targetCharacterId: null };
  emit();
}
