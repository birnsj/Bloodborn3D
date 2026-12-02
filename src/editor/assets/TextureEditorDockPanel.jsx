import { useEffect, useMemo, useState } from 'react';
import { getCatalogAsset } from '../../assets/assetCatalog.js';
import { TextureEditor } from './TextureEditor.jsx';
import { useAssetBrowser } from './AssetBrowserContext.jsx';
import {
  getTextureEditorAssetId,
  setTextureEditorAssetId,
  subscribeTextureEditorAsset,
} from './textureEditorSession.js';
import { useLayout } from '../layout/LayoutContext.jsx';
import { closePanelByKey } from '../layout/dockLayout.js';

/** Texture Editor, a tab beside the Viewport tab (drag the tab to float it; tab close dismisses). */
export function TextureEditorDockPanel() {
  const {
    registry,
    materialDefs,
    selectedAssetIds,
    updateTextureMeta,
    notify,
    revision,
  } = useAssetBrowser();
  const { dockApiRef, persistDockLayout } = useLayout();
  const [sessionId, setSessionId] = useState(getTextureEditorAssetId);

  useEffect(() => subscribeTextureEditorAsset(setSessionId), []);

  const asset = useMemo(() => {
    if (!sessionId) return null;
    return getCatalogAsset(registry, sessionId, materialDefs);
  }, [registry, materialDefs, sessionId, revision]);

  const multiCount = selectedAssetIds?.length || 1;

  const onClose = () => {
    setTextureEditorAssetId(null);
    const api = dockApiRef?.current;
    if (api) {
      closePanelByKey(api, 'textureEditor');
      persistDockLayout?.();
    }
  };

  return (
    <div className="bb-dock-panel bb-dock-panel--texture-editor">
      <div
        data-bb-tutorial="panel.textureEditor"
        className="bb-dock-panel__fill bb-texture-editor-dock"
        data-texture-editor-dock={asset?.id || ''}
      >
        {asset && asset.type === 'texture' ? (
          <TextureEditor
            key={asset.id}
            asset={asset}
            multiCount={multiCount}
            updateTextureMeta={updateTextureMeta}
            notify={notify}
            onClose={onClose}
          />
        ) : (
          <p className="bb-muted bb-texture-editor-dock__empty">
            Open a texture from the Asset Viewer (double-click or Open Preview).
          </p>
        )}
      </div>
    </div>
  );
}
