import { useCallback } from 'react';
import { useAssetBrowser } from '../assets/AssetBrowserContext.jsx';
import { useLayout } from '../layout/LayoutContext.jsx';
import { openMaterialEditorPanel } from '../layout/dockLayout.js';
import { requestPanelOpen } from '../layout/panelOpenRequest.js';
import { viewScaleFactor } from '../layout/viewScale.js';
import { ASSET_KINDS, listByKind } from '../../assets/AssetRegistry.js';
import { DEFAULT_MATERIAL_ID } from '../assets/defaultPreviewAssets.js';
import { getMaterialEditorAssetId, setMaterialEditorAssetId } from './materialEditorSession.js';
import { assetEditorNeedsClosePrompt } from '../persistence/assetCloseGuard.js';
import { useEditorSettings } from '../EditorSettingsContext.jsx';
import { isToolDockWorkspace } from '../layout/workspaceToolDock.js';
import { getLiveToolDockApi } from '../layout/liveToolDockApi.js';

/** Verify Wall when it exists, otherwise the first material in the library. */
export function pickDefaultAssetId(registry) {
  const materials = listByKind(registry, ASSET_KINDS.material);
  if (materials.some((m) => m.id === DEFAULT_MATERIAL_ID)) return DEFAULT_MATERIAL_ID;
  return materials[0]?.id || null;
}

/**
 * Opens the Material Editor (float by default; Settings → Open floating windows already tabbed).
 * Level dock on Level; workspace tool dock on Canvas / Project Art / etc.; otherwise switch to Level.
 */
export function useOpenMaterialEditor() {
  const { registry } = useAssetBrowser();
  const {
    layout, patch, dockApiRef, toolDockApiRef, persistDockLayout, setWorkspace,
  } = useLayout();
  const { settings } = useEditorSettings();
  const openAlreadyTabbed = settings.openAlreadyTabbed === true;

  return useCallback((assetId = null) => {
    // Just showing the window must not swap a dirty draft for the default asset.
    const keep = !assetId && assetEditorNeedsClosePrompt('materialEditor');
    const id = keep ? getMaterialEditorAssetId() : (assetId || pickDefaultAssetId(registry));
    if (!keep) setMaterialEditorAssetId(id);
    const opts = {
      scale: viewScaleFactor(layout.uiScale),
      openAlreadyTabbed,
    };
    if (layout.workspace === 'level') {
      const api = dockApiRef?.current;
      if (api) {
        openMaterialEditorPanel(api, null, opts);
        persistDockLayout?.();
        return;
      }
    } else if (isToolDockWorkspace(layout.workspace)) {
      const api = toolDockApiRef?.current || getLiveToolDockApi();
      if (api) {
        openMaterialEditorPanel(api, null, opts);
        patch?.({ materialEditorVisible: true });
        return;
      }
      requestPanelOpen({ panel: 'materialEditor', assetId: id });
      patch?.({ materialEditorVisible: true });
      return;
    }
    requestPanelOpen({ panel: 'materialEditor', assetId: id });
    void setWorkspace('level');
  }, [
    registry, layout.workspace, layout.uiScale, patch, dockApiRef, toolDockApiRef,
    persistDockLayout, setWorkspace, openAlreadyTabbed,
  ]);
}
