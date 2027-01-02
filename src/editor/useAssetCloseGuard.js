import { useEffect, useRef } from 'react';
import { registerAssetCloseGuard } from './persistence/assetCloseGuard.js';
import { registerSaveAllModule } from './saveAllRegistry.js';

/**
 * Keep a close guard registered while this editor is mounted.
 * @param {string} id
 * @param {{ label: string, dirty: boolean, save?: Function, discard?: Function, canSave?: boolean,
 *   discardOnClose?: boolean, saveAll?: boolean }} spec `saveAll` adds the editor to File → Save All;
 *   set it only when the editor has no Save All module of its own.
 */
export function useAssetCloseGuard(id, spec) {
  const specRef = useRef(spec);
  useEffect(() => {
    specRef.current = spec;
  });
  const inSaveAll = Boolean(spec.saveAll);
  useEffect(() => {
    if (!inSaveAll) return undefined;
    return registerSaveAllModule({
      id,
      get label() { return specRef.current.label; },
      isDirty: () => !!specRef.current.dirty,
      save: async () => { await specRef.current.save?.(); },
    });
  }, [id, inSaveAll]);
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
