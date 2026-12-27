import { MeshAssetTools } from '../assets/MeshAssetTools.jsx';
import { useAssetBrowser } from '../assets/AssetBrowserContext.jsx';

/**
 * Mesh-asset tools for the Avatars inspector. Mesh info already shows triangle / size stats,
 * so Mesh Inspection stays off. Pivot gizmo and preview rotation stay on the Level Details
 * mesh preview; here the numeric pivot, simplify, LOD, compression, and export remain.
 */
export function CharactersMeshAssetPanel({ meshAsset }) {
  const {
    importDerivedMeshGlb,
    updateMeshMeta,
    notify,
  } = useAssetBrowser();

  if (!meshAsset?.id) return null;

  const asset = {
    ...meshAsset,
    kind: 'mesh',
  };

  return (
    <MeshAssetTools
      asset={asset}
      importDerivedMeshGlb={importDerivedMeshGlb}
      updateMeshMeta={updateMeshMeta}
      notify={notify}
      categorized
      hideInspection
      hidePivotGizmo
      hidePreviewTransform
      storagePrefix="characters.mesh"
    />
  );
}
