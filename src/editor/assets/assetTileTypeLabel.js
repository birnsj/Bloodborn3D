import { isSkeletalMeshAsset } from '../characters/skeletalMeshAssets.js';

/**
 * Content Browser / Asset Viewer type line under a tile.
 * Meshes split into skeletal (skinned / rigged) vs static; material instances keep their label.
 * @param {object|null|undefined} asset Catalog or registry entry
 * @returns {string}
 */
export function assetTileTypeLabel(asset) {
  if (!asset) return '';
  const kind = asset.kind || asset.type;
  if (kind === 'material' && asset.meta?.parentId) return 'material instance';
  if (kind === 'mesh') {
    const meshEntry = asset.kind === 'mesh' ? asset : { ...asset, kind: 'mesh' };
    return isSkeletalMeshAsset(meshEntry) ? 'skeletal mesh' : 'static mesh';
  }
  if (kind === 'particle' && asset.meta?.flipbook === true) return 'particle · flipbook';
  return asset.type || kind || '';
}
