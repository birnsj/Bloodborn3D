import { useEffect, useRef } from 'react';
import { registerAssetCloseGuard } from './persistence/assetCloseGuard.js';

/**
 * Keep a close guard registered while this editor is mounted.
 * @param {string} id
 * @param {{ label: string, dirty: boolean, save?: Function, canSave?: boolean }} spec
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
    isDirty: () => !!specRef.current.dirty,
    save: () => specRef.current.save?.(),
  }), [id]);
}
