/**
 * Editors that own their keyboard shortcuts. The Level viewport keyboard checks this and
 * leaves key presses made inside these editors alone.
 */
const scopes = new Set();
let lastScope = null;
let lastPointed = null;

const viewFocus = new WeakMap();

/**
 * One scope per editor root, however many of its hooks register it.
 * @param {{ current: Element|null }} rootRef
 * @param {{ ownsSave?: boolean }} [options] `ownsSave`: plain Ctrl+S is not passed to the Level
 */
export function registerOwnedMapKeyScope(rootRef, { ownsSave = false } = {}) {
  let scope = [...scopes].find((item) => item.rootRef === rootRef);
  if (!scope) {
    scope = { rootRef, users: 0, savers: 0 };
    scopes.add(scope);
  }
  scope.users += 1;
  if (ownsSave) scope.savers += 1;
  return {
    scope,
    release() {
      if (ownsSave) scope.savers -= 1;
      scope.users -= 1;
      if (scope.users > 0) return;
      scopes.delete(scope);
      if (lastScope === scope) lastScope = null;
    },
  };
}

function scopeAt(target) {
  if (!(target instanceof Node)) return null;
  for (const scope of scopes) {
    if (scope.rootRef.current?.contains(target)) return scope;
  }
  return null;
}

/** The editor whose window `node` is part of: its title tab, frame and resize edges too. */
function scopeOfWindow(node) {
  const frame = node instanceof Element ? node.closest('.dv-groupview, .dv-resize-container') : null;
  if (!frame?.isConnected) return null;
  for (const scope of scopes) {
    if (scope.rootRef.current && frame.contains(scope.rootRef.current)) return scope;
  }
  return null;
}

/** Remember which editor was used last, in case the next key arrives on the page itself. */
export function noteOwnedMapKeyFocus(target) {
  lastScope = scopeAt(target);
  lastPointed = target;
}

/** A minimized window stays in the page, hidden, and no longer has the keys. */
function unlessMinimized(scope) {
  return scope?.rootRef.current?.closest?.('.bb-float-minimized, .is-minimized') ? null : scope;
}

export function ownedMapKeyScopeFor(target) {
  const scope = scopeAt(target) || scopeOfWindow(target);
  if (scope) return unlessMinimized(scope);
  if (target !== document.body) return null;
  // A disabled button or a title tab can drop focus to the page.
  if (lastScope?.rootRef.current?.isConnected) return unlessMinimized(lastScope);
  return unlessMinimized(scopeOfWindow(lastPointed));
}

export function isOwnedMapKeyEvent(e) {
  return scopes.size > 0 && Boolean(ownedMapKeyScopeFor(e.target));
}

/** Opened editor windows by id. Each returns its frame while it is on screen, otherwise null. */
const openedWindows = new Map();
/**
 * Editor windows have the Level's keys from the time one is opened or clicked until the user goes
 * elsewhere or none is left on screen. Closing or minimizing one leaves the keys with the others.
 */
let windowsHoldKeys = false;
/** A window that was asked for but has not drawn itself yet. */
let loadingWindow = null;
let watchingPointer = false;

/** Menus, dialogs and the minimized tray sit outside the windows they belong to. */
const NEUTRAL = '[role="menu"], [role="listbox"], [role="dialog"], [aria-modal="true"], .bb-minimized-tray';

const inEditorWindow = (node) => [...openedWindows.values()].some((frame) => frame()?.contains(node));

function onPointerDown(e) {
  if (!(e.target instanceof Element)) return;
  const inWindow = inEditorWindow(e.target);
  if (!inWindow) {
    if (e.target.closest(NEUTRAL)) return;
    // The viewport can cancel the focus change of a click, which would leave focus in the window.
    const active = document.activeElement;
    if (!scopeOfWindow(e.target) && (inEditorWindow(active) || scopeAt(active))) active.blur();
  }
  windowsHoldKeys = inWindow;
  loadingWindow = null;
}

function watchPointer() {
  if (watchingPointer) return;
  document.addEventListener('pointerdown', onPointerDown, true);
  watchingPointer = true;
}

/**
 * Give a window the keys at once, without waiting for a click inside it.
 * @param {string} id
 * @param {{ opening?: boolean }} [options] `opening`: it was just asked for, and holds the keys
 *   even if its code or data is still loading
 */
export function holdKeysForOpenWindow(id, { opening = false } = {}) {
  const registered = openedWindows.has(id);
  if (!registered && !opening) return;
  watchPointer();
  windowsHoldKeys = true;
  loadingWindow = registered ? null : id;
  // The button that opened the window would otherwise still answer to Space and Enter.
  const active = document.activeElement;
  if (active && active !== document.body && !openedWindows.get(id)?.()?.contains(active)) active.blur?.();
}

/** A window was closed from outside it (its toolbar button): those still on screen keep the keys. */
export function holdKeysForRemainingWindows() {
  watchPointer();
  windowsHoldKeys = true;
}

/**
 * Count a window as an editor window without giving it the keys.
 * @param {string} id
 * @param {() => Element|null} frame
 * @returns {() => void} call when the window closes or is minimized
 */
export function registerEditorWindow(id, frame) {
  if (typeof document === 'undefined') return () => {};
  watchPointer();
  openedWindows.set(id, frame);
  return () => {
    if (openedWindows.get(id) === frame) openedWindows.delete(id);
  };
}

/** Register a window that was just opened or restored, and give it the keys. */
export function holdKeysForEditorWindow(id, frame) {
  const release = registerEditorWindow(id, frame);
  holdKeysForOpenWindow(id);
  return release;
}

export function editorWindowHoldsKeys() {
  if (loadingWindow !== null) return true;
  return windowsHoldKeys && [...openedWindows.values()].some((frame) => frame()?.isConnected);
}

/** Let F reach the viewport showing this session from anywhere in its editor. */
export function registerOwnedMapFocus(session, focus) {
  viewFocus.set(session, focus);
  return () => {
    if (viewFocus.get(session) === focus) viewFocus.delete(session);
  };
}

export function focusOwnedMapSelection(session) {
  viewFocus.get(session)?.();
}
