import { useEffect, useRef } from 'react';
import {
  clearDraftSaveRoot,
  getActiveDraftSaveRoot,
  markDraftSaveRoot,
} from './draftSaveHotkey.js';

/**
 * When this editor root is the last-focused draft panel, Ctrl/Cmd+S (no Shift)
 * saves the dirty draft. Capture-phase so Level viewport Ctrl+S does not also fire.
 *
 * @param {object} opts
 * @param {React.RefObject<HTMLElement|null>} opts.rootRef
 * @param {boolean} opts.dirty
 * @param {boolean} [opts.saving]
 * @param {() => (void|Promise<void>)} opts.save
 * @param {boolean} [opts.enabled] false while another Ctrl+S meaning applies (e.g. sky-scene level save)
 */
export function useDraftSaveHotkey({
  rootRef,
  dirty,
  saving = false,
  save,
  enabled = true,
}) {
  const dirtyRef = useRef(dirty);
  const savingRef = useRef(saving);
  const saveRef = useRef(save);
  const enabledRef = useRef(enabled);

  useEffect(() => {
    dirtyRef.current = dirty;
    savingRef.current = saving;
    saveRef.current = save;
    enabledRef.current = enabled;
  });

  useEffect(() => {
    const root = rootRef?.current;
    if (!root) return undefined;

    const arm = () => {
      markDraftSaveRoot(root);
    };
    root.addEventListener('pointerdown', arm, true);
    root.addEventListener('focusin', arm, true);

    const onKey = (e) => {
      if (!enabledRef.current) return;
      if (!(e.ctrlKey || e.metaKey) || e.shiftKey || e.altKey) return;
      if (e.key.toLowerCase() !== 's') return;
      if (e.repeat) return;
      if (getActiveDraftSaveRoot() !== root) return;
      if (!dirtyRef.current || savingRef.current) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      // The editor's save reports its own failure.
      Promise.resolve(saveRef.current?.()).catch(() => {});
    };
    window.addEventListener('keydown', onKey, true);

    return () => {
      root.removeEventListener('pointerdown', arm, true);
      root.removeEventListener('focusin', arm, true);
      window.removeEventListener('keydown', onKey, true);
      clearDraftSaveRoot(root);
    };
  }, [rootRef]);
}
