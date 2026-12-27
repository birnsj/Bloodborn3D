import { useCallback } from 'react';
import { useAssetBrowser } from '../assets/AssetBrowserContext.jsx';
import { useLayout } from '../layout/LayoutContext.jsx';
import { openSkyboxEditorPanel } from '../layout/dockLayout.js';
import { requestPanelOpen } from '../layout/panelOpenRequest.js';
import { viewScaleFactor } from '../layout/viewScale.js';
import { ASSET_KINDS, listByKind } from '../../assets/AssetRegistry.js';
import { getSkyboxEditorAssetId, setSkyboxEditorAssetId } from './skyboxEditorSession.js';
import { assetEditorNeedsClosePrompt } from '../persistence/assetCloseGuard.js';
import { useEditorSettings } from '../EditorSettingsContext.jsx';
import { isToolDockWorkspace } from '../layout/workspaceToolDock.js';
import { getLiveToolDockApi } from '../layout/liveToolDockApi.js';

/** First skybox in the library, or null. */
export function pickDefaultSkyboxAssetId(registry) {
  const skyboxes = listByKind(registry, ASSET_KINDS.skybox);
  return skyboxes[0]?.id || null;
}

/**
 * Opens the Skybox Editor (float by default; Settings → Open floating windows already tabbed).
 * Level dock on Level; workspace tool dock on live non-Level editors; otherwise switch to Level.
 */
export function useOpenSkyboxEditor() {
  const { registry, selectAsset } = useAssetBrowser();
  const {
    layout, patch, dockApiRef, toolDockApiRef, persistDockLayout, setWorkspace,
  } = useLayout();
  const { settings } = useEditorSettings();
  const openAlreadyTabbed = settings.openAlreadyTabbed === true;

  return useCallback((assetId = null) => {
    // Just showing the window must not swap a dirty draft for the default asset.
    const keep = !assetId && assetEditorNeedsClosePrompt('skyboxEditor');
    const id = keep ? getSkyboxEditorAssetId() : (assetId || pickDefaultSkyboxAssetId(registry));
    if (!keep) setSkyboxEditorAssetId(id);
    if (id) selectAsset?.(id);
    const opts = {
      scale: viewScaleFactor(layout.uiScale),
      openAlreadyTabbed,
    };
    if (layout.workspace === 'level') {
      const api = dockApiRef?.current;
      if (api) {
        openSkyboxEditorPanel(api, null, opts);
        persistDockLayout?.();
        return;
      }
    } else if (isToolDockWorkspace(layout.workspace)) {
      const api = toolDockApiRef?.current || getLiveToolDockApi();
      if (api) {
        openSkyboxEditorPanel(api, null, opts);
        patch?.({ skyboxEditorVisible: true });
        return;
      }
      requestPanelOpen({ panel: 'skyboxEditor', assetId: id });
      patch?.({ skyboxEditorVisible: true });
      return;
    }
    requestPanelOpen({ panel: 'skyboxEditor', assetId: id });
    void setWorkspace('level');
  }, [
    registry, selectAsset, layout.workspace, layout.uiScale, patch, dockApiRef, toolDockApiRef,
    persistDockLayout, setWorkspace, openAlreadyTabbed,
  ]);
}
