import { useCallback } from 'react';
import { useAssetBrowser } from '../assets/AssetBrowserContext.jsx';
import { useLayout } from '../layout/LayoutContext.jsx';
import { openMaterialEditorPanel } from '../layout/dockLayout.js';
import { requestPanelOpen } from '../layout/panelOpenRequest.js';
import { ASSET_KINDS, listByKind } from '../../assets/AssetRegistry.js';
import { DEFAULT_MATERIAL_ID } from '../assets/defaultPreviewAssets.js';
import { setMaterialEditorAssetId } from './materialEditorSession.js';

/** Verify Wall when it exists, otherwise the first material in the library. */
export function pickDefaultAssetId(registry) {
  const materials = listByKind(registry, ASSET_KINDS.material);
  if (materials.some((m) => m.id === DEFAULT_MATERIAL_ID)) return DEFAULT_MATERIAL_ID;
  return materials[0]?.id || null;
}

/**
 * Opens the Material Editor (a tab beside the Viewport tab) from anywhere. It lives in the Level
 * dock, so from another workspace this switches to Level and opens it there.
 */
export function useOpenMaterialEditor() {
  const { registry } = useAssetBrowser();
  const { layout, dockApiRef, persistDockLayout, setWorkspace } = useLayout();

  return useCallback((assetId = null) => {
    const id = assetId || pickDefaultAssetId(registry);
    setMaterialEditorAssetId(id);
    const api = dockApiRef?.current;
    if (api && layout.workspace === 'level') {
      openMaterialEditorPanel(api);
      persistDockLayout?.();
      return;
    }
    requestPanelOpen({ panel: 'materialEditor', assetId: id });
    void setWorkspace('level');
  }, [registry, layout.workspace, dockApiRef, persistDockLayout, setWorkspace]);
}
