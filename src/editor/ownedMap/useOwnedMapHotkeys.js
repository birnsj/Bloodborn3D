import { useEffect, useRef } from 'react';
import { useEditor } from '../EditorContext.jsx';
import { cameraBookmarkSlotFromEvent } from '../viewport/cameraBookmarks.js';
import { handleTabModeCycle } from '../viewport/viewportModeCycle.js';
import {
  focusOwnedMapSelection,
  noteOwnedMapKeyFocus,
  ownedMapKeyScopeFor,
  registerOwnedMapKeyScope,
} from './ownedMapKeyboardScope.js';

function isTypingTarget(target) {
  return target instanceof HTMLInputElement
    || target instanceof HTMLTextAreaElement
    || target instanceof HTMLSelectElement
    || Boolean(target?.isContentEditable);
}

const noop = () => {};

/**
 * Shortcuts pressed inside an owned-map editor (Sky Works, Prefab Editor).
 * Returns true when the key was used by this editor.
 */
export function handleOwnedMapKeyDown(e, { session, editor = {}, onDelete = null } = {}) {
  const key = String(e.key || '').toLowerCase();
  const mod = e.ctrlKey || e.metaKey;
  const setStatus = editor.setStatus || noop;
  const setPivotEditMode = editor.setPivotEditMode || noop;

  if (mod) {
    const bookmark = cameraBookmarkSlotFromEvent(e);
    if (bookmark && !e.altKey && !e.shiftKey) {
      e.preventDefault();
      return true;
    }
    if (key === 's' && !e.shiftKey) {
      // A dirty draft is already saved by useDraftSaveHotkey.
      e.preventDefault();
      return true;
    }
    if (key === 'd') {
      e.preventDefault();
      // The camera's WASD fly listener sits on window.
      e.stopPropagation();
      if (session && !e.repeat) {
        const grid = Number(editor.gridSize) || 25;
        const copies = session.duplicateSelected({ offset: { x: grid, y: 0, z: 0 } }) || [];
        if (copies.length) setStatus(copies.length === 1 ? 'Duplicated 1 actor' : `Duplicated ${copies.length} actors`);
      }
      return true;
    }
    if (key === 'a') {
      e.preventDefault();
      e.stopPropagation();
      session?.selectAllActors();
      return true;
    }
    return false;
  }
  if (e.altKey) return false;

  if (e.key === 'Delete' || e.key === 'Backspace') {
    if (!session) return false;
    e.preventDefault();
    if (onDelete?.()) return true;
    session.deleteSelected();
    return true;
  }
  if (key === 'f') {
    if (!session) return false;
    e.preventDefault();
    focusOwnedMapSelection(session);
    return true;
  }

  if (e.key === 'Tab') {
    if (e.defaultPrevented) return false;
    return handleTabModeCycle(e, {
      tool: 'select',
      transformMode: editor.transformMode,
      setTransformMode: editor.setTransformMode || noop,
      cycleScaleTransform: () => editor.setTransformMode?.('scale'),
      setPivotEditMode,
      setStatus,
    });
  }
  if (key === 'w') {
    setPivotEditMode(false);
    editor.setTransformMode?.('move');
    return true;
  }
  if (key === 'e') {
    setPivotEditMode(false);
    editor.setTransformMode?.('rotate');
    return true;
  }
  if (key === 'r') {
    e.preventDefault();
    setPivotEditMode(false);
    editor.setTransformMode?.('scale');
    setStatus('Scale (R)');
    return true;
  }
  if (key === 'g' && e.shiftKey) {
    e.preventDefault();
    editor.toggleGridSnap?.();
    return true;
  }
  if (e.key === '[' || e.key === ']') {
    e.preventDefault();
    editor.cycleGridSize?.(e.key === '[' ? -1 : 1);
    return true;
  }
  return false;
}

/**
 * Keyboard shortcuts for an owned-map editor. Key presses inside `rootRef` never run the
 * Level shortcuts, which check `isOwnedMapKeyEvent`. `enabled` is false while no map is open.
 */
export function useOwnedMapHotkeys({ rootRef, session, enabled = true, onDelete = null }) {
  const editor = useEditor();
  const latestRef = useRef({ session, enabled, editor, onDelete });
  useEffect(() => {
    latestRef.current = { session, enabled, editor, onDelete };
  });

  useEffect(() => {
    const { scope, release } = registerOwnedMapKeyScope(rootRef, { ownsSave: true });
    const onFocus = (e) => noteOwnedMapKeyFocus(e.target);
    const onKey = (e) => {
      if (ownedMapKeyScopeFor(e.target) !== scope) return;
      if (isTypingTarget(e.target)) return;
      const current = latestRef.current;
      if (current.editor?.mode && current.editor.mode !== 'edit') return;
      const active = current.enabled ? current.session : null;
      if (handleOwnedMapKeyDown(e, { session: active, editor: current.editor || {}, onDelete: current.onDelete })
        && (e.key === 'Delete' || e.key === 'Backspace')) {
        e.stopPropagation();
      }
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('focusin', onFocus, true);
    document.addEventListener('pointerdown', onFocus, true);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('focusin', onFocus, true);
      document.removeEventListener('pointerdown', onFocus, true);
      release();
    };
  }, [rootRef]);
}
