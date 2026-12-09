import { useCallback } from 'react';
import { useAssetBrowser } from '../assets/AssetBrowserContext.jsx';
import { useLayout } from '../layout/LayoutContext.jsx';
import { useEditorSettings } from '../EditorSettingsContext.jsx';
import { openImageEditorPanel } from '../layout/dockLayout.js';
import { viewScaleFactor } from '../layout/viewScale.js';
import { requestPanelOpen } from '../layout/panelOpenRequest.js';
import { ensureImageEditSource } from './imageEditLaunch.js';

/**
 * Opens the Image Editor from anywhere. Mirrors useOpenTextureEditor: from another workspace
 * it switches to the Level Editor, whose dock opens the panel once it is ready.
 * Floating vs tabbed follows Edit → Settings → Open floating windows already tabbed.
 * With no picture selected, loads the Engine Content verify checker.
 */
export function useOpenImageEditor() {
  const { registry } = useAssetBrowser();
  const { layout, dockApiRef, persistDockLayout, setWorkspace } = useLayout();
  const { settings } = useEditorSettings();
  const scale = viewScaleFactor(layout.uiScale);
  const openAlreadyTabbed = settings.openAlreadyTabbed === true;

  return useCallback(() => {
    ensureImageEditSource(registry);
    const api = dockApiRef?.current;
    if (api && layout.workspace === 'level') {
      openImageEditorPanel(api, { scale, openAlreadyTabbed });
      persistDockLayout?.();
      return;
    }
    requestPanelOpen({ panel: 'imageEditor' });
    void setWorkspace('level');
  }, [registry, layout.workspace, dockApiRef, persistDockLayout, setWorkspace, scale, openAlreadyTabbed]);
}
