/**
 * Editors that own their keyboard shortcuts. The Level viewport keyboard checks this and
 * leaves key presses made inside these editors alone.
 */
const scopes = new Set();
let lastScope = null;

const viewFocus = new WeakMap();

export function registerOwnedMapKeyScope(rootRef) {
  const scope = { rootRef };
  scopes.add(scope);
  return {
    scope,
    release() {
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

/** Remember which editor was used last, in case a disabled button drops focus to the page. */
export function noteOwnedMapKeyFocus(target) {
  lastScope = scopeAt(target);
}

export function ownedMapKeyScopeFor(target) {
  const scope = scopeAt(target);
  if (scope) return scope;
  if (target === document.body && lastScope?.rootRef.current?.isConnected) return lastScope;
  return null;
}

export function isOwnedMapKeyEvent(e) {
  return scopes.size > 0 && Boolean(ownedMapKeyScopeFor(e.target));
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
