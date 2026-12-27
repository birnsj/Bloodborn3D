import { useCallback } from 'react';
import { useAssetBrowser } from './AssetBrowserContext.jsx';
import { useLayout } from '../layout/LayoutContext.jsx';
import { openTextureEditorPanel } from '../layout/dockLayout.js';
import { requestPanelOpen } from '../layout/panelOpenRequest.js';
import { viewScaleFactor } from '../layout/viewScale.js';
import { ASSET_KINDS, listByKind } from '../../assets/AssetRegistry.js';
import { getTextureEditorAssetId, setTextureEditorAssetId } from './textureEditorSession.js';
import { assetEditorNeedsClosePrompt } from '../persistence/assetCloseGuard.js';
import { useEditorSettings } from '../EditorSettingsContext.jsx';
import { isToolDockWorkspace } from '../layout/workspaceToolDock.js';
import { getLiveToolDockApi } from '../layout/liveToolDockApi.js';

/** First texture in the library, or null when there are none (panel shows its empty hint). */
export function pickDefaultTextureAssetId(registry) {
  return listByKind(registry, ASSET_KINDS.texture)[0]?.id || null;
}

/**
 * Opens the Texture Editor (float by default; Settings → Open floating windows already tabbed).
 * Level dock on Level; workspace tool dock on live non-Level editors; otherwise switch to Level.
 */
export function useOpenTextureEditor() {
  const { registry } = useAssetBrowser();
  const {
    layout, patch, dockApiRef, toolDockApiRef, persistDockLayout, setWorkspace,
  } = useLayout();
  const { settings } = useEditorSettings();
  const openAlreadyTabbed = settings.openAlreadyTabbed === true;

  return useCallback((assetId = null) => {
    // Just showing the window must not swap a dirty draft for the default asset.
    const keep = !assetId && assetEditorNeedsClosePrompt('textureEditor');
    const id = keep ? getTextureEditorAssetId() : (assetId || pickDefaultTextureAssetId(registry));
    if (!keep) setTextureEditorAssetId(id);
    const opts = {
      scale: viewScaleFactor(layout.uiScale),
      openAlreadyTabbed,
    };
    if (layout.workspace === 'level') {
      const api = dockApiRef?.current;
      if (api) {
        openTextureEditorPanel(api, null, opts);
        persistDockLayout?.();
        return;
      }
    } else if (isToolDockWorkspace(layout.workspace)) {
      const api = toolDockApiRef?.current || getLiveToolDockApi();
      if (api) {
        openTextureEditorPanel(api, null, opts);
        patch?.({ textureEditorVisible: true });
        return;
      }
      requestPanelOpen({ panel: 'textureEditor', assetId: id });
      patch?.({ textureEditorVisible: true });
      return;
    }
    requestPanelOpen({ panel: 'textureEditor', assetId: id });
    void setWorkspace('level');
  }, [
    registry, layout.workspace, layout.uiScale, patch, dockApiRef, toolDockApiRef,
    persistDockLayout, setWorkspace, openAlreadyTabbed,
  ]);
}
