import { useMemo } from 'react';
import { useAssetBrowser } from '../assets/AssetBrowserContext.jsx';

/**
 * Meshes and prefabs that can be dragged into the sky scene viewport. The drag uses the same
 * payload as the Content Browser (`beginAssetDrag`), and the nested viewport's drop handler places
 * it into the sky scene. Filtered from the registry directly, so the Content Browser's search box
 * does not hide or change this list.
 */
export function SkySceneAssetList() {
  const { registry, beginAssetDrag } = useAssetBrowser();
  const assets = useMemo(() => (registry?.assets || [])
    .filter((asset) => asset.kind === 'mesh' || asset.kind === 'prefab')
    .slice()
    .sort((a, b) => (a.name || a.id).localeCompare(b.name || b.id)), [registry]);

  if (assets.length === 0) {
    return <p className="bb-muted bb-sky-scene-assets__empty">No meshes or prefabs yet.</p>;
  }

  return (
    <ul className="bb-sky-scene-assets" aria-label="Meshes and prefabs">
      {assets.map((asset) => (
        <li key={asset.id}>
          <div
            className="bb-sky-scene-assets__item"
            draggable
            title="Drag into the sky scene viewport"
            onDragStart={(event) => beginAssetDrag(event, asset)}
          >
            <span className="bb-muted">{asset.kind === 'prefab' ? 'Prefab' : 'Mesh'}</span>
            {' '}
            {asset.name || asset.id}
          </div>
        </li>
      ))}
    </ul>
  );
}
