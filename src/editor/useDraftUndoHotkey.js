import { useEffect, useRef } from 'react';

const TEXT_INPUT_TYPES = new Set([
  'text', 'search', 'email', 'url', 'tel', 'password', 'number',
  'date', 'time', 'datetime-local', 'month', 'week',
]);
const FOCUSABLE = 'input, textarea, select, button, a[href], [contenteditable], [tabindex]';

/** A field where the browser's own undo of typed text should win. */
function keepsNativeUndo(element) {
  if (element.closest?.('[contenteditable]:not([contenteditable="false"])')) return true;
  if (element.tagName === 'TEXTAREA') return true;
  return element.tagName === 'INPUT' && TEXT_INPUT_TYPES.has(element.type);
}

/**
 * Ctrl/Cmd+Z, Ctrl+Shift+Z and Ctrl+Y for an editor that keeps its own draft history.
 * Only keys pressed inside `rootRef` count, and they never reach the Level shortcuts on `window`,
 * even when there is nothing left to undo.
 */
export function useDraftUndoHotkey({ rootRef, undo, redo }) {
  const handlersRef = useRef({ undo, redo });
  useEffect(() => {
    handlersRef.current = { undo, redo };
  });

  useEffect(() => {
    const inRoot = (target) => (
      target instanceof Node && Boolean(rootRef.current?.contains(target))
    );
    // A button that disables itself (Save, the last Undo) drops focus to the page.
    let usedLast = false;
    const onFocusIn = (e) => { usedLast = inRoot(e.target); };
    const onKey = (e) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      if (!inRoot(e.target) && !(usedLast && e.target === document.body)) return;
      const key = e.key.toLowerCase();
      if (key !== 'z' && key !== 'y') return;
      // `document` hears the key before `window`, where the Level shortcuts listen.
      e.stopPropagation();
      if (keepsNativeUndo(e.target)) return;
      e.preventDefault();
      if (key === 'y' || e.shiftKey) handlersRef.current.redo?.();
      else handlersRef.current.undo?.();
    };
    // Clicking a picture or empty space must leave focus in the editor, or the next Ctrl+Z is the Level's.
    const onPointerDown = (e) => {
      usedLast = inRoot(e.target);
      if (!usedLast) return;
      const root = rootRef.current;
      const control = e.target.closest?.(FOCUSABLE);
      if (control && control !== root && root.contains(control)) return;
      if (!root.hasAttribute('tabindex')) root.setAttribute('tabindex', '-1');
      root.focus({ preventScroll: true });
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onPointerDown, true);
    document.addEventListener('focusin', onFocusIn, true);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerdown', onPointerDown, true);
      document.removeEventListener('focusin', onFocusIn, true);
    };
  }, [rootRef]);
}
