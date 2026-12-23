/**
 * Asset Viewer type filter. Types match the Content Browser object folders,
 * plus Timelines and Canvases which have their own kinds.
 */

import { isEnvironmentMapAsset } from './AssetRegistry.js';

export const ASSET_TYPE_FILTERS = Object.freeze([
  { id: 'mesh', label: 'Meshes' },
  { id: 'material', label: 'Materials' },
  { id: 'texture', label: 'Textures' },
  { id: 'environment', label: 'Environments' },
  { id: 'prefab', label: 'Prefabs' },
  { id: 'particle', label: 'Particles' },
  { id: 'level', label: 'Levels' },
  { id: 'audio', label: 'Sounds' },
  { id: 'video', label: 'Videos' },
  { id: 'timeline', label: 'Timelines' },
  { id: 'canvas', label: 'Canvases' },
  { id: 'ai', label: 'AI Assets' },
  { id: 'lensflare', label: 'Lensflares' },
  { id: 'skybox', label: 'Skyboxes' },
  { id: 'controller', label: 'Controllers' },
]);

export const ASSET_TYPE_FILTER_IDS = Object.freeze(ASSET_TYPE_FILTERS.map((row) => row.id));

function folderPath(asset) {
  return String(asset?.folder || '').replace(/\\/g, '/');
}

function inFolder(asset, name) {
  const folder = folderPath(asset);
  return folder === name
    || folder.endsWith(`/${name}`)
    || folder.includes(`/${name}/`)
    || folder.startsWith(`${name}/`);
}

/** User-facing type id for one catalog / registry asset. */
export function assetTypeFilterId(asset) {
  if (!asset) return '';
  if (inFolder(asset, 'AI Assets')) return 'ai';
  const kind = asset.kind || asset.type || '';
  if (kind === 'texture' && (isEnvironmentMapAsset(asset) || inFolder(asset, 'Environments'))) {
    return 'environment';
  }
  return kind;
}

export function allAssetTypesEnabled(enabledIds) {
  if (!enabledIds) return true;
  return ASSET_TYPE_FILTER_IDS.every((id) => enabledIds.has(id));
}

export function assetMatchesTypeFilter(asset, enabledIds) {
  if (allAssetTypesEnabled(enabledIds)) return true;
  return enabledIds.has(assetTypeFilterId(asset));
}
