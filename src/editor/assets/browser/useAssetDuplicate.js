// Part of AssetBrowserProvider, grouped by concern. Called once from AssetBrowserContext.jsx.
import { useCallback } from 'react';
import {
  normalizeRegistry,
  findAsset,
} from '../../../assets/AssetRegistry.js';
import { duplicateBinaryAsset } from '../../../io/assetFileApi.js';
import { assetKindSupportsDuplicate } from '../../../assets/duplicateAsset.js';

export function useAssetDuplicate({
  registry,
  setRegistry,
  setRevision,
  setStatus,
  notify,
  selectAsset,
  duplicateMaterial,
  duplicateLensflare,
  duplicateParticle,
  duplicateSkybox,
  duplicateController,
  duplicatePrefab,
}) {
  /** Asset Viewer Duplicate: dispatches by kind (binary copy or definition create). */
  const duplicateAssetById = useCallback(async (assetId) => {
    const entry = findAsset(registry, assetId);
    if (!entry) throw new Error('Asset not found');
    const kind = entry.kind;
    if (!assetKindSupportsDuplicate(kind)) {
      throw new Error(kind === 'level'
        ? 'Levels cannot be duplicated from the Asset Viewer yet.'
        : 'This asset cannot be duplicated.');
    }
    if (kind === 'material') return duplicateMaterial(assetId);
    if (kind === 'lensflare') return duplicateLensflare(assetId);
    if (kind === 'particle') return duplicateParticle(assetId);
    if (kind === 'skybox') return duplicateSkybox(assetId);
    if (kind === 'controller') return duplicateController(assetId);
    if (kind === 'prefab') return duplicatePrefab(assetId);
    if (kind === 'texture' || kind === 'mesh') {
      setStatus(`Duplicating ${entry.name}…`);
      const result = await duplicateBinaryAsset(assetId);
      setRegistry(normalizeRegistry(result.registry));
      setRevision((r) => r + 1);
      selectAsset(result.asset.id);
      notify(`Duplicated ${result.asset.name}`);
      return { asset: result.asset };
    }
    throw new Error('This asset cannot be duplicated.');
  }, [
    registry,
    selectAsset,
    duplicateMaterial,
    duplicateLensflare,
    duplicateParticle,
    duplicateSkybox,
    duplicateController,
    duplicatePrefab,
    notify,
    setStatus,
    setRevision,
    setRegistry,
  ]);

  return {
    duplicateAssetById,
  };
}
