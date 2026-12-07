import { useEffect } from 'react';

// Dirty indicator and the unsaved-changes browser guard. Moved verbatim out of EditorContext.jsx.

/** How long edits must settle before the dirty indicator is recomputed. */
const DIRTY_RECHECK_MS = 200;
export function useDirtyTracking({
  world,
  revision,
  historyFlags,
  setDirty,
  savedStateRef,
  worldRef,
}) {
  // Recompute the dirty indicator after edits settle (serializing the world
  // is too heavy to do on every drag frame).
  useEffect(() => {
    const id = window.setTimeout(() => {
      setDirty(savedStateRef.current.isDirty(worldRef.current));
    }, DIRTY_RECHECK_MS);
    return () => window.clearTimeout(id);
  }, [revision, historyFlags, world]);

  // Browser-level guard against closing the tab with unsaved edits.
  useEffect(() => {
    const onBeforeUnload = (event) => {
      if (!savedStateRef.current.isDirty(worldRef.current)) return;
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, []);
}
