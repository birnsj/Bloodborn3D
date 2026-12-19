/**
 * Tracks which draft asset editor last received focus / pointer so Ctrl+S
 * can save that draft instead of the level (Materials, Particles, Skybox, …).
 */

/** @type {HTMLElement|null} */
let activeRoot = null;

export function markDraftSaveRoot(root) {
  activeRoot = root || null;
}

export function getActiveDraftSaveRoot() {
  return activeRoot;
}

export function clearDraftSaveRoot(root) {
  if (activeRoot === root) activeRoot = null;
}

/** Test-only. */
export function __testClearDraftSaveRoot() {
  activeRoot = null;
}
