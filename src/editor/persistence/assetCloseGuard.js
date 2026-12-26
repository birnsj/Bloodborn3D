/**
 * Ask before an asset editor closes. Closing never writes the asset unless the
 * user chooses Save. Clean editors close with no prompt.
 */

/** @typedef {{ label: string, isDirty: () => boolean, save?: () => (Promise<unknown>|unknown), canSave?: boolean }} AssetCloseGuard */

/** @type {Map<string, AssetCloseGuard>} */
const guards = new Map();

/** @type {(guard: AssetCloseGuard) => Promise<'save'|'discard'|'cancel'>} */
let promptClose = async () => 'cancel';

/**
 * @param {string} id dock panel id, or `canvas` for Whiteboard
 * @param {AssetCloseGuard} guard
 * @returns {() => void}
 */
export function registerAssetCloseGuard(id, guard) {
  if (!id || !guard || typeof guard.isDirty !== 'function') {
    throw new Error('registerAssetCloseGuard requires id and isDirty');
  }
  guards.set(id, guard);
  return () => {
    if (guards.get(id) === guard) guards.delete(id);
  };
}

/** @param {(guard: AssetCloseGuard) => Promise<'save'|'discard'|'cancel'>} fn */
export function installAssetClosePrompt(fn) {
  promptClose = typeof fn === 'function' ? fn : async () => 'cancel';
  return () => {
    promptClose = async () => 'cancel';
  };
}

function dirtyNow(guard) {
  try {
    return !!guard?.isDirty?.();
  } catch {
    return false;
  }
}

/** Sync check so a clean close stays immediate. */
export function assetEditorNeedsClosePrompt(id) {
  const guard = guards.get(id);
  return !!(guard && dirtyNow(guard));
}

/**
 * @param {string} id
 * @returns {Promise<boolean>} true when the editor may close
 */
export async function allowCloseAssetEditor(id) {
  const guard = guards.get(id);
  if (!guard || !dirtyNow(guard)) return true;
  const choice = await promptClose(guard);
  if (choice === 'discard') return true;
  if (choice !== 'save') return false;
  if (typeof guard.save !== 'function') return false;
  try {
    await guard.save();
  } catch {
    return false;
  }
  return true;
}

/** Prompt for every registered dirty asset editor, in registration order. */
export async function allowCloseAllAssetEditors() {
  for (const id of [...guards.keys()]) {
    if (!(await allowCloseAssetEditor(id))) return false;
  }
  return true;
}

/** Test helper. */
export function resetAssetCloseGuardsForTests() {
  guards.clear();
  promptClose = async () => 'cancel';
}
