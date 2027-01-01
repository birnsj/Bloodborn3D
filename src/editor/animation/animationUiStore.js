/**
 * Selection for Animation workspace.
 * Target character and weapon ids are remembered like Sky Box (localStorage + in-memory),
 * so leaving Animation and coming back (or reloading) keeps the last pick.
 * Clip selection stays session-only in memory.
 */

const TARGET_STORAGE_KEY = 'bloodbound.editor.animationTargetCharacter.v1';
const TARGET_KIND_STORAGE_KEY = 'bloodbound.editor.animationTargetKind.v1';
const TARGET_WEAPON_STORAGE_KEY = 'bloodbound.editor.animationTargetWeapon.v1';
const LISTENERS = new Set();

function readStoredId(key) {
  try {
    const raw = localStorage.getItem(key);
    const id = typeof raw === 'string' ? raw.trim() : '';
    return id || null;
  } catch {
    return null;
  }
}

function writeStoredId(key, id) {
  try {
    if (id) localStorage.setItem(key, id);
    else localStorage.removeItem(key);
  } catch {
    /* ignore */
  }
}

function readStoredKind() {
  const kind = readStoredId(TARGET_KIND_STORAGE_KEY);
  return kind === 'weapon' ? 'weapon' : 'character';
}

let state = {
  selectedId: null,
  targetKind: readStoredKind(),
  targetCharacterId: readStoredId(TARGET_STORAGE_KEY),
  targetWeaponId: readStoredId(TARGET_WEAPON_STORAGE_KEY),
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

export function setAnimationTargetKind(kind) {
  const next = kind === 'weapon' ? 'weapon' : 'character';
  if (state.targetKind === next) return state;
  state = { ...state, targetKind: next };
  writeStoredId(TARGET_KIND_STORAGE_KEY, next);
  emit();
  return state;
}

export function setAnimationTargetCharacter(id) {
  const next = id || null;
  if (state.targetCharacterId === next) return state;
  state = { ...state, targetCharacterId: next };
  writeStoredId(TARGET_STORAGE_KEY, next);
  emit();
  return state;
}

export function setAnimationTargetWeapon(id) {
  const next = id || null;
  if (state.targetWeaponId === next) return state;
  state = { ...state, targetWeaponId: next };
  writeStoredId(TARGET_WEAPON_STORAGE_KEY, next);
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
  try { localStorage.removeItem(TARGET_KIND_STORAGE_KEY); } catch { /* ignore */ }
  try { localStorage.removeItem(TARGET_WEAPON_STORAGE_KEY); } catch { /* ignore */ }
  state = {
    selectedId: null,
    targetKind: 'character',
    targetCharacterId: null,
    targetWeaponId: null,
  };
  emit();
}
