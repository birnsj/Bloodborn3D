/**
 * Ask before an asset editor closes or opens another asset. Neither writes the asset unless the
 * user chooses Save. Clean editors carry on with no prompt.
 */

/**
 * `discardOnClose`: the draft lives in a module-level store, so closing the editor does not drop
 * it and Don't Save has to call `discard`.
 * @typedef {{ label: string, isDirty: () => boolean, save?: () => (Promise<unknown>|unknown), discard?: () => void, canSave?: boolean, discardOnClose?: boolean }} AssetCloseGuard
 */

/** @type {Map<string, AssetCloseGuard>} */
const guards = new Map();

/** Asset changes waiting on the prompt, one per editor. */
const pendingChanges = new Map();

/** @type {(guard: AssetCloseGuard, options?: { switching?: boolean }) => Promise<'save'|'discard'|'cancel'>} */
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

/** Editors holding unsaved work right now, for tab close and Package Game. */
export function listDirtyAssetGuards() {
  return [...guards.values()].filter(dirtyNow);
}

/** Sync check so a clean close stays immediate. */
export function assetEditorNeedsClosePrompt(id) {
  const guard = guards.get(id);
  return !!(guard && dirtyNow(guard));
}

async function resolveDirty(guard, options) {
  const choice = await promptClose(guard, options);
  if (choice === 'discard') return 'discard';
  if (choice !== 'save') return 'cancel';
  if (typeof guard.save !== 'function') return 'cancel';
  try {
    await guard.save();
  } catch {
    return 'cancel';
  }
  return 'save';
}

/**
 * @param {string} id
 * @returns {Promise<boolean>} true when the editor may close
 */
export async function allowCloseAssetEditor(id) {
  const guard = guards.get(id);
  if (!guard || !dirtyNow(guard)) return true;
  const result = await resolveDirty(guard);
  if (result === 'discard' && guard.discardOnClose) guard.discard?.();
  return result !== 'cancel';
}

/**
 * Ask before an editor that stays open moves to another asset. Don't Save drops the draft now, so
 * nothing later treats it as unsaved.
 * @param {string} id
 * @returns {Promise<boolean>} true when the editor may change asset
 */
export async function allowAssetChange(id) {
  return allowGuardedAssetChange(guards.get(id));
}

/**
 * Same prompt as `allowAssetChange`, for a draft that is not the editor's close guard.
 * Avatars uses this so Character switching asks only about the Prefab, and Controller
 * switching asks only about the Controller.
 * @param {AssetCloseGuard|null|undefined} guard
 * @returns {Promise<boolean>}
 */
export async function allowGuardedAssetChange(guard) {
  if (!guard || !dirtyNow(guard)) return true;
  const result = await resolveDirty(guard, { switching: true });
  if (result === 'discard') guard.discard?.();
  return result !== 'cancel';
}

/**
 * Ask several editors about one change. Drafts are dropped only when every editor allowed it,
 * so cancelling a later prompt does not lose an earlier editor's work.
 * @param {string[]} ids
 * @returns {Promise<boolean>}
 */
export async function allowAssetChanges(ids) {
  const discards = [];
  for (const id of ids) {
    const guard = guards.get(id);
    if (!guard || !dirtyNow(guard)) continue;
    const result = await resolveDirty(guard, { switching: true });
    if (result === 'cancel') return false;
    if (result === 'discard') discards.push(guard);
  }
  for (const guard of discards) guard.discard?.();
  return true;
}

/** Ask every editor before a change that replaces all their assets (a project switch). */
export function allowAllAssetChanges() {
  return allowAssetChanges([...guards.keys()]);
}

/**
 * The one way an editor changes asset. A clean editor changes at once (returns true); a dirty one
 * asks first and `apply` runs only if allowed. A request made while the prompt is up replaces the
 * waiting one.
 * @param {string} id
 * @param {() => void} apply
 * @returns {true | Promise<boolean>}
 */
export function routeAssetChange(id, apply) {
  const waiting = pendingChanges.get(id);
  if (waiting) {
    waiting.apply = apply;
    return waiting.promise;
  }
  if (!assetEditorNeedsClosePrompt(id)) {
    apply();
    return true;
  }
  const entry = { apply, promise: null };
  pendingChanges.set(id, entry);
  entry.promise = allowAssetChange(id).then(
    (ok) => {
      pendingChanges.delete(id);
      if (ok) entry.apply();
      return ok;
    },
    () => {
      pendingChanges.delete(id);
      return false;
    },
  );
  return entry.promise;
}

/**
 * Run a change that closes every asset editor (Reset Layout, apply a saved layout). Runs at once
 * when nothing is dirty; otherwise returns a promise that resolves null on Cancel.
 */
export function whenAssetEditorsMayClose(apply) {
  if (![...guards.values()].some(dirtyNow)) return apply();
  return allowCloseAllAssetEditors().then((ok) => (ok ? apply() : null));
}

/** Prompt for every registered dirty asset editor, in registration order. */
export async function allowCloseAllAssetEditors() {
  // Stored drafts are dropped only once nothing was cancelled: a Cancel keeps every editor open.
  const discards = [];
  for (const id of [...guards.keys()]) {
    const guard = guards.get(id);
    if (!guard || !dirtyNow(guard)) continue;
    const result = await resolveDirty(guard);
    if (result === 'cancel') return false;
    if (result === 'discard' && guard.discardOnClose) discards.push(guard);
  }
  for (const guard of discards) guard.discard?.();
  return true;
}

/** Test helper. */
export function resetAssetCloseGuardsForTests() {
  guards.clear();
  pendingChanges.clear();
  promptClose = async () => 'cancel';
}
