/** Open Help → Encyclopedia from menus or workspaces (optional term deep-link). */

const LISTENERS = new Set();

let state = {
  open: false,
  session: 0,
  termId: null,
};

function emit() {
  for (const listener of LISTENERS) {
    try { listener(state); } catch { /* ignore */ }
  }
}

export function getEncyclopediaUiState() {
  return state;
}

export function subscribeEncyclopediaUi(listener) {
  LISTENERS.add(listener);
  return () => LISTENERS.delete(listener);
}

/** Open (or re-open) Encyclopedia; remount session clears search. */
export function openEncyclopedia(termId = null) {
  state = {
    open: true,
    session: state.session + 1,
    termId: termId || null,
  };
  emit();
  return state;
}

export function closeEncyclopedia() {
  if (!state.open) return state;
  state = { ...state, open: false };
  emit();
  return state;
}
