import { useEffect, useRef } from 'react';
import { useEditor } from '../EditorContext.jsx';
import { useAssetBrowser } from '../assets/AssetBrowserContext.jsx';
import { useLayout } from './LayoutContext.jsx';
import { activateDetailsTab, detailsFocusKey } from './focusDetailsOnSelection.js';

/**
 * When an actor or asset is selected, bring the Details tab forward.
 * World Settings stays put while the selection is empty, and while the
 * current selection does not change.
 */
export function FocusDetailsOnSelection({ dockReady = false }) {
  const { selectedActorIds } = useEditor();
  const { selectedAssetId } = useAssetBrowser();
  const { dockApiRef, persistDockLayout } = useLayout();
  const prevKeyRef = useRef('');
  const key = detailsFocusKey(selectedActorIds, selectedAssetId);

  useEffect(() => {
    if (!dockReady) return undefined;
    if (!key) {
      prevKeyRef.current = '';
      return undefined;
    }
    if (key === prevKeyRef.current) return undefined;
    prevKeyRef.current = key;
    const api = dockApiRef?.current;
    if (!api) return undefined;
    const wasClosed = !api.getPanel('details');
    activateDetailsTab(api);
    if (wasClosed) persistDockLayout?.();
    return undefined;
  }, [dockReady, key, dockApiRef, persistDockLayout]);

  return null;
}
