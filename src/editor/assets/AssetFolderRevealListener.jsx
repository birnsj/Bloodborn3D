import { useEffect } from 'react';
import { revealAssetInExplorer } from '../../io/assetFileApi.js';
import { loadTreeCollapseState, saveTreeCollapseState } from '../../ui/usePersistedCollapseSet.js';
import { useLayout } from '../layout/LayoutContext.jsx';
import { useAssetBrowser } from './AssetBrowserContext.jsx';
import {
  folderAncestorPaths,
  resolveRevealTarget,
  REVEAL_ASSET_FOLDER_EVENT,
  REVEAL_ASSET_IN_EXPLORER_EVENT,
} from './revealAssetFolder.js';

/**
 * Handles the asset right-click items from any menu:
 * - Navigate to Asset Folder: opens the Level workspace's Content Browser on the asset's folder
 *   and highlights the asset in the Asset Viewer.
 * - Open in Explorer: selects the asset's file in Windows Explorer (dev server API).
 * Always mounted (EditorShell), so it also works while those panels are closed.
 */
export function AssetFolderRevealListener() {
  const { registry, selectAsset, notify } = useAssetBrowser();
  const { layout, patch, setWorkspace, ensurePanel } = useLayout();

  useEffect(() => {
    const onReveal = async (event) => {
      const target = resolveRevealTarget(registry, event.detail?.assetId);
      if (!target) {
        notify?.('That asset is not in the Content Browser.', { dialog: false });
        return;
      }
      // Open the folder's parents in the tree. The tree keeps this set in localStorage, so it
      // also applies when the Content Browser is closed or the workspace is not Level yet.
      const { collapsed, allCollapsed } = loadTreeCollapseState('contentBrowser');
      const open = new Set(collapsed);
      for (const parent of folderAncestorPaths(target.folder)) open.delete(parent);
      saveTreeCollapseState('contentBrowser', open, allCollapsed);

      if (layout.workspace !== 'level') await setWorkspace('level');
      patch({ contentFolder: target.folder });
      ensurePanel('content');
      ensurePanel('assetViewer');
      selectAsset(target.assetId);
    };
    window.addEventListener(REVEAL_ASSET_FOLDER_EVENT, onReveal);
    return () => window.removeEventListener(REVEAL_ASSET_FOLDER_EVENT, onReveal);
  }, [registry, selectAsset, notify, layout.workspace, patch, setWorkspace, ensurePanel]);

  useEffect(() => {
    const onExplorer = async (event) => {
      const assetId = event.detail?.assetId;
      if (!assetId) return;
      try {
        await revealAssetInExplorer(assetId);
      } catch (err) {
        notify?.(err.message || 'Could not open Explorer', { dialog: true });
      }
    };
    window.addEventListener(REVEAL_ASSET_IN_EXPLORER_EVENT, onExplorer);
    return () => window.removeEventListener(REVEAL_ASSET_IN_EXPLORER_EVENT, onExplorer);
  }, [notify]);

  return null;
}
