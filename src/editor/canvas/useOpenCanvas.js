import { useCallback } from 'react';
import { useAssetBrowser } from '../assets/AssetBrowserContext.jsx';
import { useLayout } from '../layout/LayoutContext.jsx';
import { ensureDefaultCanvas, openCanvas } from './canvasFiles.js';

/**
 * Opens the Canvas work board (full workspace). Ensures a Default board exists, then switches workspace.
 */
export function useOpenCanvas() {
  const { registry, refreshRegistry } = useAssetBrowser();
  const { setWorkspace } = useLayout();

  return useCallback(async (assetId = null) => {
    if (assetId) {
      await openCanvas(assetId, { force: true });
    } else {
      await ensureDefaultCanvas({ registry, refreshRegistry });
    }
    await setWorkspace('canvas');
  }, [registry, refreshRegistry, setWorkspace]);
}
