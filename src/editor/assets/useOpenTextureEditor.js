import { useCallback } from 'react';
import { useAssetBrowser } from './AssetBrowserContext.jsx';
import { useLayout } from '../layout/LayoutContext.jsx';
import { openTextureEditorPanel } from '../layout/dockLayout.js';
import { requestPanelOpen } from '../layout/panelOpenRequest.js';
import { ASSET_KINDS, listByKind } from '../../assets/AssetRegistry.js';
import { setTextureEditorAssetId } from './textureEditorSession.js';

/** First texture in the library, or null when there are none (panel shows its empty hint). */
export function pickDefaultTextureAssetId(registry) {
  return listByKind(registry, ASSET_KINDS.texture)[0]?.id || null;
}

/**
 * Opens the Texture Editor (a tab beside the Viewport tab) from anywhere. Mirrors
 * useOpenMaterialEditor: from another workspace it switches to Level and opens it there.
 */
export function useOpenTextureEditor() {
  const { registry } = useAssetBrowser();
  const { layout, dockApiRef, persistDockLayout, setWorkspace } = useLayout();

  return useCallback((assetId = null) => {
    const id = assetId || pickDefaultTextureAssetId(registry);
    setTextureEditorAssetId(id);
    const api = dockApiRef?.current;
    if (api && layout.workspace === 'level') {
      openTextureEditorPanel(api);
      persistDockLayout?.();
      return;
    }
    requestPanelOpen({ panel: 'textureEditor', assetId: id });
    void setWorkspace('level');
  }, [registry, layout.workspace, dockApiRef, persistDockLayout, setWorkspace]);
}
