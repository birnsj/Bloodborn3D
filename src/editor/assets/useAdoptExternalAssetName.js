import { useEffect, useRef } from 'react';
import { subscribeExternalAssetRename } from './assetExternalMutation.js';

/** Clean open editors adopt a Content Browser display rename without reloading. */
export function useAdoptExternalAssetName(assetId, dirty, applyName) {
  const dirtyRef = useRef(dirty);
  const applyRef = useRef(applyName);
  useEffect(() => {
    dirtyRef.current = dirty;
    applyRef.current = applyName;
  });
  useEffect(() => subscribeExternalAssetRename((id, name) => {
    if (!assetId || id !== assetId || dirtyRef.current) return;
    applyRef.current?.(name);
  }), [assetId]);
}
