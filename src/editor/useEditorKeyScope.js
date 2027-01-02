import { useEffect } from 'react';
import { noteOwnedMapKeyFocus, registerOwnedMapKeyScope } from './ownedMap/ownedMapKeyboardScope.js';

const FOCUSABLE = 'input, textarea, select, button, a[href], [contenteditable], [tabindex]';

function focusRoot(root) {
  if (!root.hasAttribute('tabindex')) root.setAttribute('tabindex', '-1');
  root.focus({ preventScroll: true });
}

/**
 * Keys pressed inside `rootRef` belong to that editor: the Level shortcuts leave them alone.
 * Clicking anywhere in the editor keeps keyboard focus in it.
 * @param {{ current: HTMLElement|null }} rootRef
 * @param {{ focusOnMount?: boolean }} [options]
 */
export function useEditorKeyScope(rootRef, { focusOnMount = false } = {}) {
  useEffect(() => {
    const { release } = registerOwnedMapKeyScope(rootRef);
    const onFocusIn = (e) => noteOwnedMapKeyFocus(e.target);
    // Clicking a picture or empty space must leave focus in the editor, or the next key is the Level's.
    const onPointerDown = (e) => {
      noteOwnedMapKeyFocus(e.target);
      const root = rootRef.current;
      if (!root || !(e.target instanceof Node) || !root.contains(e.target)) return;
      const control = e.target.closest?.(FOCUSABLE);
      if (control && control !== root && root.contains(control)) return;
      focusRoot(root);
    };
    document.addEventListener('focusin', onFocusIn, true);
    document.addEventListener('pointerdown', onPointerDown, true);
    if (focusOnMount && rootRef.current) {
      focusRoot(rootRef.current);
      noteOwnedMapKeyFocus(rootRef.current);
    }
    return () => {
      document.removeEventListener('focusin', onFocusIn, true);
      document.removeEventListener('pointerdown', onPointerDown, true);
      release();
    };
  }, [rootRef, focusOnMount]);
}
