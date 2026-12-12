import { useCallback } from 'react';
import { useAssetBrowser } from '../assets/AssetBrowserContext.jsx';
import { useLayout } from '../layout/LayoutContext.jsx';
import { openParticleEditorPanel } from '../layout/dockLayout.js';
import { requestPanelOpen } from '../layout/panelOpenRequest.js';
import { viewScaleFactor } from '../layout/viewScale.js';
import { ASSET_KINDS, listByKind } from '../../assets/AssetRegistry.js';
import { setParticleEditorAssetId } from './particleEditorSession.js';
import { useEditorSettings } from '../EditorSettingsContext.jsx';

/** First particle system in the library, or null. */
export function pickDefaultParticleAssetId(registry) {
  const particles = listByKind(registry, ASSET_KINDS.particle);
  return particles[0]?.id || null;
}

/**
 * Opens the Particle Editor (float by default; Settings → Open floating windows already tabbed).
 * Lives in the Level dock; from another workspace this switches to Level and opens it there.
 */
export function useOpenParticleEditor() {
  const { registry } = useAssetBrowser();
  const { layout, dockApiRef, persistDockLayout, setWorkspace } = useLayout();
  const { settings } = useEditorSettings();
  const openAlreadyTabbed = settings.openAlreadyTabbed === true;

  return useCallback((assetId = null) => {
    const id = assetId || pickDefaultParticleAssetId(registry);
    setParticleEditorAssetId(id);
    const api = dockApiRef?.current;
    if (api && layout.workspace === 'level') {
      openParticleEditorPanel(api, null, {
        scale: viewScaleFactor(layout.uiScale),
        openAlreadyTabbed,
      });
      persistDockLayout?.();
      return;
    }
    requestPanelOpen({ panel: 'particleEditor', assetId: id });
    void setWorkspace('level');
  }, [registry, layout.workspace, layout.uiScale, dockApiRef, persistDockLayout, setWorkspace, openAlreadyTabbed]);
}
