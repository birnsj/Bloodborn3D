import { useCallback } from 'react';
import { useAssetBrowser } from '../assets/AssetBrowserContext.jsx';
import { useLayout } from '../layout/LayoutContext.jsx';
import { openPrefabEditorPanel } from '../layout/dockLayout.js';
import { requestPanelOpen } from '../layout/panelOpenRequest.js';
import { viewScaleFactor } from '../layout/viewScale.js';
import { ASSET_KINDS, listByKind } from '../../assets/AssetRegistry.js';
import { PISTOL_PREFAB_ID, WEAPON_PREFAB_ID } from '../../prefabs/weaponPrefab.js';
import { getPrefabEditorAssetId, setPrefabEditorAssetId } from './prefabEditorSession.js';
import { assetEditorNeedsClosePrompt } from '../persistence/assetCloseGuard.js';
import { useEditorSettings } from '../EditorSettingsContext.jsx';
import { isToolDockWorkspace } from '../layout/workspaceToolDock.js';
import { getLiveToolDockApi } from '../layout/liveToolDockApi.js';

export function pickDefaultPrefabAssetId(registry) {
  const prefabs = listByKind(registry, ASSET_KINDS.prefab);
  if (prefabs.some((p) => p.id === PISTOL_PREFAB_ID)) return PISTOL_PREFAB_ID;
  if (prefabs.some((p) => p.id === WEAPON_PREFAB_ID)) return WEAPON_PREFAB_ID;
  return prefabs[0]?.id || null;
}

/**
 * Opens the Prefab Editor (float by default). Level dock on Level; workspace tool dock elsewhere.
 */
export function useOpenPrefabEditor() {
  const { registry } = useAssetBrowser();
  const {
    layout, patch, dockApiRef, toolDockApiRef, persistDockLayout, setWorkspace,
  } = useLayout();
  const { settings } = useEditorSettings();
  const openAlreadyTabbed = settings.openAlreadyTabbed === true;

  return useCallback((assetId = null) => {
    const keep = !assetId && assetEditorNeedsClosePrompt('prefabEditor');
    const id = keep ? getPrefabEditorAssetId() : (assetId || pickDefaultPrefabAssetId(registry));
    if (!keep) setPrefabEditorAssetId(id);
    const opts = {
      scale: viewScaleFactor(layout.uiScale),
      openAlreadyTabbed,
    };
    if (layout.workspace === 'level') {
      const api = dockApiRef?.current;
      if (api) {
        openPrefabEditorPanel(api, null, opts);
        persistDockLayout?.();
        return;
      }
    } else if (isToolDockWorkspace(layout.workspace)) {
      const api = toolDockApiRef?.current || getLiveToolDockApi();
      if (api) {
        openPrefabEditorPanel(api, null, opts);
        patch?.({ prefabEditorVisible: true });
        return;
      }
      requestPanelOpen({ panel: 'prefabEditor', assetId: id });
      patch?.({ prefabEditorVisible: true });
      return;
    }
    requestPanelOpen({ panel: 'prefabEditor', assetId: id });
    void setWorkspace('level');
  }, [
    registry, layout.workspace, layout.uiScale, patch, dockApiRef, toolDockApiRef,
    persistDockLayout, setWorkspace, openAlreadyTabbed,
  ]);
}
