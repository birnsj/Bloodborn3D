/** Whether the Modular Piece Editor window is open. */

let open = false;
const listeners = new Set();

export const isModularPieceEditorOpen = () => open;

export function subscribeModularPieceEditor(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function setModularPieceEditorOpen(next) {
  if (open === Boolean(next)) return;
  open = Boolean(next);
  for (const listener of listeners) listener();
}
