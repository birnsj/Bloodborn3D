import { AssetInspector } from '../assets/AssetInspector.jsx';
import { useAssetBrowser } from '../assets/AssetBrowserContext.jsx';
import { tutorialProps } from '../../ui/hoverHelp/helpProps.js';

/**
 * Selected Content Browser asset in the Details panel (not a separate window).
 * A plain click on a texture opens Edit Image; right-click → Open Preview opens the Texture Editor.
 */
export function AssetDetailsSection({ asset, multiCount = 1 }) {
  const {
    importDerivedMeshGlb,
    updateMeshMeta,
    updateTextureMeta,
    notify,
  } = useAssetBrowser();

  if (!asset) {
    return (
      <p className="bb-muted" data-asset-details-empty>
        Select an asset in the Asset Viewer.
      </p>
    );
  }

  return (
    <div className="bb-asset-details" data-asset-details={asset.id} {...tutorialProps('details.asset')}>
      <p className="bb-muted bb-asset-details__hint">
        Content Browser asset
        {multiCount > 1 ? ` · ${multiCount} selected` : ''}
      </p>
      <AssetInspector
        key={asset.id}
        asset={asset}
        mode="panel"
        multiCount={multiCount}
        importDerivedMeshGlb={importDerivedMeshGlb}
        updateMeshMeta={updateMeshMeta}
        updateTextureMeta={updateTextureMeta}
        notify={notify}
      />
    </div>
  );
}
