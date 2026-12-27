import { useCallback } from 'react';
import { useAssetBrowser } from '../assets/AssetBrowserContext.jsx';
import { useLayout } from '../layout/LayoutContext.jsx';
import { openLensflareEditorPanel } from '../layout/dockLayout.js';
import { requestPanelOpen } from '../layout/panelOpenRequest.js';
import { viewScaleFactor } from '../layout/viewScale.js';
import { ASSET_KINDS, listByKind } from '../../assets/AssetRegistry.js';
import { getLensflareEditorAssetId, setLensflareEditorAssetId } from './lensflareEditorSession.js';
import { assetEditorNeedsClosePrompt } from '../persistence/assetCloseGuard.js';
import { useEditorSettings } from '../EditorSettingsContext.jsx';
import { isToolDockWorkspace } from '../layout/workspaceToolDock.js';
import { getLiveToolDockApi } from '../layout/liveToolDockApi.js';

/** First lensflare in the library, or null. */
export function pickDefaultLensflareAssetId(registry) {
  const list = listByKind(registry, ASSET_KINDS.lensflare);
  return list[0]?.id || null;
}

/**
 * Opens the Lensflare Editor (float by default; Settings → Open floating windows already tabbed).
 * Level dock on Level; workspace tool dock on live non-Level editors; otherwise switch to Level.
 */
export function useOpenLensflareEditor() {
  const { registry, selectAsset } = useAssetBrowser();
  const {
    layout, patch, dockApiRef, toolDockApiRef, persistDockLayout, setWorkspace,
  } = useLayout();
  const { settings } = useEditorSettings();
  const openAlreadyTabbed = settings.openAlreadyTabbed === true;

  return useCallback((assetId = null) => {
    // Just showing the window must not swap a dirty draft for the default asset.
    const keep = !assetId && assetEditorNeedsClosePrompt('lensflareEditor');
    const id = keep ? getLensflareEditorAssetId() : (assetId || pickDefaultLensflareAssetId(registry));
    if (!keep) setLensflareEditorAssetId(id);
    if (id) selectAsset?.(id);
    const opts = {
      scale: viewScaleFactor(layout.uiScale),
      openAlreadyTabbed,
    };
    if (layout.workspace === 'level') {
      const api = dockApiRef?.current;
      if (api) {
        openLensflareEditorPanel(api, null, opts);
        persistDockLayout?.();
        return;
      }
    } else if (isToolDockWorkspace(layout.workspace)) {
      const api = toolDockApiRef?.current || getLiveToolDockApi();
      if (api) {
        openLensflareEditorPanel(api, null, opts);
        patch?.({ lensflareEditorVisible: true });
        return;
      }
      requestPanelOpen({ panel: 'lensflareEditor', assetId: id });
      patch?.({ lensflareEditorVisible: true });
      return;
    }
    requestPanelOpen({ panel: 'lensflareEditor', assetId: id });
    void setWorkspace('level');
  }, [
    registry, selectAsset, layout.workspace, layout.uiScale, patch, dockApiRef, toolDockApiRef,
    persistDockLayout, setWorkspace, openAlreadyTabbed,
  ]);
}
