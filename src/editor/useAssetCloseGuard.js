import { useEffect, useRef } from 'react';
import { registerAssetCloseGuard } from './persistence/assetCloseGuard.js';

/**
 * Keep a close guard registered while this editor is mounted.
 * @param {string} id
 * @param {{ label: string, dirty: boolean, save?: Function, discard?: Function, canSave?: boolean,
 *   discardOnClose?: boolean }} spec
 */
export function useAssetCloseGuard(id, spec) {
  const specRef = useRef(spec);
  useEffect(() => {
    specRef.current = spec;
  });
  useEffect(() => registerAssetCloseGuard(id, {
    get label() { return specRef.current.label; },
    get canSave() {
      return specRef.current.canSave !== false && typeof specRef.current.save === 'function';
    },
    get discardOnClose() { return !!specRef.current.discardOnClose; },
    isDirty: () => !!specRef.current.dirty,
    save: () => specRef.current.save?.(),
    discard: () => {
      specRef.current.discard?.();
      // Clean at once; the re-render that reverts the draft has not happened yet.
      specRef.current = { ...specRef.current, dirty: false };
    },
  }), [id]);
}
