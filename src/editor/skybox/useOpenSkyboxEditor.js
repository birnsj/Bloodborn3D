import { useCallback } from 'react';
import { useAssetBrowser } from '../assets/AssetBrowserContext.jsx';
import { useEditor } from '../EditorContext.jsx';
import { useLayout } from '../layout/LayoutContext.jsx';
import { openSkyboxEditorPanel } from '../layout/dockLayout.js';
import { requestPanelOpen } from '../layout/panelOpenRequest.js';
import { viewScaleFactor } from '../layout/viewScale.js';
import { ASSET_KINDS, findAsset, listByKind } from '../../assets/AssetRegistry.js';
import { levelSkyboxId } from '../../rules/levelSkyRule.js';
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
 * Skybox the loaded level is drawing: the Skybox actor first, then World Settings.
 * A missing id falls back to the first library sky.
 */
export function pickSceneSkyboxAssetId(registry, world) {
  const id = levelSkyboxId(world);
  const asset = id ? findAsset(registry, id) : null;
  if (asset?.kind === ASSET_KINDS.skybox) return id;
  return pickDefaultSkyboxAssetId(registry);
}

/**
 * Sky Works follows the loaded level's sky when the level changes.
 * The first time, an already chosen sky stays (Asset Viewer). A later level
 * change switches unless the draft is dirty. Nothing is chosen before the level exists.
 */
export function nextSkyWorksSceneFollow({
  worldReady,
  levelName,
  sceneSkyId,
  followedLevel,
  sessionId,
  dirty,
}) {
  if (!worldReady || !levelName || !sceneSkyId) {
    return { followedLevel, applyId: null };
  }
  if (followedLevel == null) {
    return {
      followedLevel: levelName,
      applyId: sessionId ? null : sceneSkyId,
    };
  }
  if (followedLevel === levelName) return { followedLevel, applyId: null };
  if (dirty) return { followedLevel: levelName, applyId: null };
  return {
    followedLevel: levelName,
    applyId: sessionId === sceneSkyId ? null : sceneSkyId,
  };
}

/**
 * Opens the Skybox Editor (float by default; Settings → Open floating windows already tabbed).
 * Level dock on Level; workspace tool dock on live non-Level editors; otherwise switch to Level.
 */
export function useOpenSkyboxEditor() {
  const { registry, selectAsset } = useAssetBrowser();
  const { world } = useEditor();
  const {
    layout, patch, dockApiRef, toolDockApiRef, persistDockLayout, setWorkspace,
  } = useLayout();
  const { settings } = useEditorSettings();
  const openAlreadyTabbed = settings.openAlreadyTabbed === true;

  return useCallback((assetId = null) => {
    // Just showing the window must not swap a dirty draft for the default asset.
    const keep = !assetId && assetEditorNeedsClosePrompt('skyboxEditor');
    const id = keep ? getSkyboxEditorAssetId() : (assetId || pickSceneSkyboxAssetId(registry, world));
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
    registry, world, selectAsset, layout.workspace, layout.uiScale, patch, dockApiRef, toolDockApiRef,
    persistDockLayout, setWorkspace, openAlreadyTabbed,
  ]);
}
