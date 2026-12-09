import { useCallback } from 'react';
import { useAssetBrowser } from './AssetBrowserContext.jsx';
import { useLayout } from '../layout/LayoutContext.jsx';
import { openTextureEditorPanel } from '../layout/dockLayout.js';
import { requestPanelOpen } from '../layout/panelOpenRequest.js';
import { viewScaleFactor } from '../layout/viewScale.js';
import { ASSET_KINDS, listByKind } from '../../assets/AssetRegistry.js';
import { setTextureEditorAssetId } from './textureEditorSession.js';
import { useEditorSettings } from '../EditorSettingsContext.jsx';

/** First texture in the library, or null when there are none (panel shows its empty hint). */
export function pickDefaultTextureAssetId(registry) {
  return listByKind(registry, ASSET_KINDS.texture)[0]?.id || null;
}

/**
 * Opens the Texture Editor (float by default; Settings → Open floating windows already tabbed).
 * Mirrors useOpenMaterialEditor: from another workspace it switches to Level and opens it there.
 */
export function useOpenTextureEditor() {
  const { registry } = useAssetBrowser();
  const { layout, dockApiRef, persistDockLayout, setWorkspace } = useLayout();
  const { settings } = useEditorSettings();
  const openAlreadyTabbed = settings.openAlreadyTabbed === true;

  return useCallback((assetId = null) => {
    const id = assetId || pickDefaultTextureAssetId(registry);
    setTextureEditorAssetId(id);
    const api = dockApiRef?.current;
    if (api && layout.workspace === 'level') {
      openTextureEditorPanel(api, null, {
        scale: viewScaleFactor(layout.uiScale),
        openAlreadyTabbed,
      });
      persistDockLayout?.();
      return;
    }
    requestPanelOpen({ panel: 'textureEditor', assetId: id });
    void setWorkspace('level');
  }, [registry, layout.workspace, layout.uiScale, dockApiRef, persistDockLayout, setWorkspace, openAlreadyTabbed]);
}
