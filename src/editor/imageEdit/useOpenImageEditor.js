import { useCallback } from 'react';
import { useAssetBrowser } from '../assets/AssetBrowserContext.jsx';
import { useLayout } from '../layout/LayoutContext.jsx';
import { useEditorSettings } from '../EditorSettingsContext.jsx';
import { openImageEditorPanel } from '../layout/dockLayout.js';
import { viewScaleFactor } from '../layout/viewScale.js';
import { requestPanelOpen } from '../layout/panelOpenRequest.js';
import { isToolDockWorkspace } from '../layout/workspaceToolDock.js';
import { getLiveToolDockApi } from '../layout/liveToolDockApi.js';
import { ensureImageEditSource } from './imageEditLaunch.js';

/**
 * Opens the Image Editor from anywhere.
 * On Level: Level dock. On Canvas / Project Art / etc.: that workspace's tool dock
 * (float or dock beside the full-screen editor). From a placeholder workspace: switch to Level.
 */
export function useOpenImageEditor() {
  const { registry } = useAssetBrowser();
  const {
    layout, patch, dockApiRef, toolDockApiRef, persistDockLayout, setWorkspace,
  } = useLayout();
  const { settings } = useEditorSettings();
  const scale = viewScaleFactor(layout.uiScale);
  const openAlreadyTabbed = settings.openAlreadyTabbed === true;

  return useCallback(() => {
    ensureImageEditSource(registry);
    const opts = { scale, openAlreadyTabbed };
    if (layout.workspace === 'level') {
      const api = dockApiRef?.current;
      if (api) {
        openImageEditorPanel(api, opts);
        persistDockLayout?.();
        return;
      }
    } else if (isToolDockWorkspace(layout.workspace)) {
      const api = toolDockApiRef?.current || getLiveToolDockApi();
      if (api) {
        openImageEditorPanel(api, opts);
        patch?.({ imageEditorVisible: true });
        return;
      }
      requestPanelOpen({ panel: 'imageEditor' });
      patch?.({ imageEditorVisible: true });
      return;
    }
    requestPanelOpen({ panel: 'imageEditor' });
    void setWorkspace('level');
  }, [
    registry, layout.workspace, patch, dockApiRef, toolDockApiRef,
    persistDockLayout, setWorkspace, scale, openAlreadyTabbed,
  ]);
}
