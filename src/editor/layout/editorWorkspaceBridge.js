/**
 * Tiny bridge so non-React modules (handoffs, stores) can request a workspace
 * switch without importing LayoutContext.
 */

let handler = null;

/** Register from LayoutContext (one active handler). */
export function setEditorWorkspaceHandler(fn) {
  handler = typeof fn === 'function' ? fn : null;
}

/** Ask the shell to switch workspaces (no-op if no handler). */
export function requestEditorWorkspace(workspaceId) {
  const id = String(workspaceId || '').trim();
  if (!id || !handler) return;
  try {
    handler(id);
  } catch {
    // ignore
  }
}
