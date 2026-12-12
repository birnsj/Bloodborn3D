import { ASSET_KINDS } from './AssetRegistry.js';

/**
 * Kinds that support Asset Viewer Duplicate.
 * Levels keep their own file workflows (no Duplicate here yet).
 */
export function assetKindSupportsDuplicate(kind) {
  const k = String(kind || '');
  return k === ASSET_KINDS.texture
    || k === ASSET_KINDS.mesh
    || k === ASSET_KINDS.material
    || k === ASSET_KINDS.prefab
    || k === ASSET_KINDS.lensflare
    || k === ASSET_KINDS.skybox
    || k === ASSET_KINDS.particle
    || k === ASSET_KINDS.controller;
}

/** Display name for a duplicated asset (`Foo` → `Foo Copy`). */
export function duplicateAssetDisplayName(name, suffix = ' Copy') {
  const base = String(name || '').trim() || 'Asset';
  const s = String(suffix || ' Copy');
  return `${base}${s}`;
}
