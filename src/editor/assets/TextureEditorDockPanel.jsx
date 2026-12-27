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
import { useEditorDialogs } from '../../ui/dialogs/EditorDialogContext.jsx';
import { promptSaveAsName } from '../saveAs.js';
import { EditorIdentityBar } from '../layout/EditorIdentityBar.jsx';

/** Texture Editor, a tab beside the Viewport tab (drag the tab to float it; tab close dismisses). */
export function TextureEditorDockPanel({ api }) {
  const {
    registry,
    materialDefs,
    selectedAssetIds,
    updateTextureMeta,
    duplicateAssetById,
    renameAssetDisplayName,
    notify,
    revision,
  } = useAssetBrowser();
  const { dockApiRef, persistDockLayout } = useLayout();
  const { prompt } = useEditorDialogs();
  const [sessionId, setSessionId] = useState(getTextureEditorAssetId);

  useEffect(() => subscribeTextureEditorAsset(setSessionId), []);

  const asset = useMemo(() => {
    if (!sessionId) return null;
    return getCatalogAsset(registry, sessionId, materialDefs);
  }, [registry, materialDefs, sessionId, revision]);

  const multiCount = selectedAssetIds?.length || 1;

  // Set from the open asset, so a switch that waited on the unsaved prompt still renames the tab.
  const tabName = asset?.name || null;
  useEffect(() => {
    if (api && tabName) api.setTitle?.(tabName);
  }, [api, tabName]);

  // A copy of the image with the draft sampling; the open texture keeps its saved settings.
  const onSaveAs = async (meta) => {
    if (!asset?.id) return;
    const name = await promptSaveAsName(prompt, { kindLabel: 'Texture', currentName: asset.name });
    if (!name) return;
    const created = await duplicateAssetById(asset.id);
    const newId = created?.asset?.id;
    if (!newId) return;
    await renameAssetDisplayName(newId, name);
    if (meta?.sampler || meta?.transform) await updateTextureMeta(newId, meta);
    // The draft sampling is in the copy, so there is nothing to ask about.
    setTextureEditorAssetId(newId, { force: true });
    notify(`Saved texture as ${name}`);
  };

  const onClose = () => {
    const api = dockApiRef?.current;
    if (!api) {
      setTextureEditorAssetId(null);
      return;
    }
    void Promise.resolve(closePanelByKey(api, 'textureEditor')).then((ok) => {
      if (ok === false) return;
      // closePanelByKey already asked; the editor may not have unmounted yet.
      setTextureEditorAssetId(null, { force: true });
      persistDockLayout?.();
    });
  };

  return (
    <div className="bb-dock-panel bb-dock-panel--texture-editor">
      {asset && asset.type === 'texture' ? null : (
        <EditorIdentityBar editorId="textureEditor" />
      )}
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
            onSaveAs={onSaveAs}
          />
        ) : (
          <p className="bb-muted bb-texture-editor-dock__empty">
            Open a texture from the Asset Viewer (right-click → Open Preview).
          </p>
        )}
      </div>
    </div>
  );
}
