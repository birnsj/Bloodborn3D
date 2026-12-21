import { useCallback } from 'react';
import { useAssetBrowser } from '../assets/AssetBrowserContext.jsx';
import { useLayout } from '../layout/LayoutContext.jsx';
import { openParticleEditorPanel } from '../layout/dockLayout.js';
import { requestPanelOpen } from '../layout/panelOpenRequest.js';
import { viewScaleFactor } from '../layout/viewScale.js';
import { ASSET_KINDS, listByKind } from '../../assets/AssetRegistry.js';
import { getParticleEditorAssetId, setParticleEditorAssetId } from './particleEditorSession.js';
import { readLatestParticleOpenArt } from './particleOpenArtLatest.js';
import { useEditorSettings } from '../EditorSettingsContext.jsx';
import { isToolDockWorkspace } from '../layout/workspaceToolDock.js';
import { getLiveToolDockApi } from '../layout/liveToolDockApi.js';

/** First particle system in the library, or null. */
export function pickDefaultParticleAssetId(registry) {
  const particles = listByKind(registry, ASSET_KINDS.particle);
  return particles[0]?.id || null;
}

/**
 * Opens the Particle Editor (float by default; Settings → Open floating windows already tabbed).
 * Level dock on Level; workspace tool dock on live non-Level editors; otherwise switch to Level.
 */
export function useOpenParticleEditor() {
  const { registry } = useAssetBrowser();
  const {
    layout, patch, dockApiRef, toolDockApiRef, persistDockLayout, setWorkspace,
  } = useLayout();
  const { settings } = useEditorSettings();
  const openAlreadyTabbed = settings.openAlreadyTabbed === true;

  return useCallback((assetId = null) => {
    const latest = readLatestParticleOpenArt();
    const id = assetId
      || latest?.particleId
      || getParticleEditorAssetId()
      || pickDefaultParticleAssetId(registry);
    setParticleEditorAssetId(id);
    const opts = {
      scale: viewScaleFactor(layout.uiScale),
      openAlreadyTabbed,
    };
    if (layout.workspace === 'level') {
      const api = dockApiRef?.current;
      if (api) {
        openParticleEditorPanel(api, null, opts);
        persistDockLayout?.();
        return;
      }
    } else if (isToolDockWorkspace(layout.workspace)) {
      const api = toolDockApiRef?.current || getLiveToolDockApi();
      if (api) {
        openParticleEditorPanel(api, null, opts);
        patch?.({ particleEditorVisible: true });
        return;
      }
      requestPanelOpen({ panel: 'particleEditor', assetId: id });
      patch?.({ particleEditorVisible: true });
      return;
    }
    requestPanelOpen({ panel: 'particleEditor', assetId: id });
    void setWorkspace('level');
  }, [
    registry, layout.workspace, layout.uiScale, patch, dockApiRef, toolDockApiRef,
    persistDockLayout, setWorkspace, openAlreadyTabbed,
  ]);
}
