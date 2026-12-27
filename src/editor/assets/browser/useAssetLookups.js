// Part of AssetBrowserProvider, grouped by concern. Called once from AssetBrowserContext.jsx.
import { useCallback, useEffect } from 'react';
import { listCatalogAssets } from '../../../assets/assetCatalog.js';
import { findAsset } from '../../../assets/AssetRegistry.js';
import { skyboxFromRegistryEntry } from '../../../skybox/SkyboxDefinition.js';
import { setPreviewSkyLibrary } from '../../../runtime/previewSky.js';
import { publicAssetUrl } from '../../../io/assetFileApi.js';

export function useAssetLookups({
  registry,
  revision,
  searchQuery,
  materialDefs,
  prefabDefs,
}) {
  const queryAssets = useCallback((folder) => {
    return listCatalogAssets(registry, {
      folder,
      query: searchQuery,
      materialDefs,
      prefabDefs,
    });
  }, [registry, searchQuery, materialDefs, prefabDefs, revision]);

  const getTextureUrl = useCallback((id) => {
    const entry = findAsset(registry, id);
    if (!entry || entry.kind !== 'texture') return null;
    const base = publicAssetUrl(entry.path);
    if (!base) return null;
    // Cache-bust when texture bytes are replaced in-place (same path).
    const v = Number(entry.updatedAt) || 0;
    const sep = base.includes('?') ? '&' : '?';
    return `${base}${sep}v=${v}`;
  }, [registry, revision]);

  const getAudioUrl = useCallback((id) => {
    const entry = findAsset(registry, id);
    if (!entry || entry.kind !== 'audio') return null;
    const base = publicAssetUrl(entry.path);
    if (!base) return null;
    const v = Number(entry.updatedAt) || 0;
    const sep = base.includes('?') ? '&' : '?';
    return `${base}${sep}v=${v}`;
  }, [registry, revision]);

  /** Rich texture source for materialFactory (url + sampler/transform meta). */
  const getTextureAsset = useCallback((id) => {
    const entry = findAsset(registry, id);
    if (!entry || entry.kind !== 'texture') return null;
    const url = getTextureUrl(id);
    if (!url) return null;
    return {
      id: entry.id,
      url,
      path: entry.path,
      meta: entry.meta || {},
      format: entry.meta?.format || null,
      name: entry.name,
    };
  }, [registry, revision, getTextureUrl]);

  const getMeshBoundsMeters = useCallback((id) => {
    const entry = findAsset(registry, id);
    const box = entry?.meta?.boundingBoxMeters;
    if (!box || typeof box !== 'object') return null;
    const x = Number(box.x);
    const y = Number(box.y);
    const z = Number(box.z);
    if (![x, y, z].every((v) => Number.isFinite(v) && v > 0)) return null;
    return { x, y, z };
  }, [registry]);

  const getMeshBoundsCenterMeters = useCallback((id) => {
    const entry = findAsset(registry, id);
    const c = entry?.meta?.boundingBoxCenterMeters;
    if (!c || typeof c !== 'object') return null;
    const x = Number(c.x);
    const y = Number(c.y);
    const z = Number(c.z);
    if (![x, y, z].every((v) => Number.isFinite(v))) return null;
    return { x, y, z };
  }, [registry]);

  const getMeshUrl = useCallback((id) => {
    const entry = findAsset(registry, id);
    if (!entry || entry.kind !== 'mesh') return null;
    return publicAssetUrl(entry.path);
  }, [registry, revision]);

  // Skybox objects keep their full definition in registry meta, so reads are synchronous.
  const getSkyboxDefinition = useCallback(
    (id) => skyboxFromRegistryEntry(findAsset(registry, id)),
    [registry],
  );

  // Publish the project's skies to every 3D preview's Sky Box picker.
  useEffect(() => {
    const definitions = (registry?.assets || [])
      .filter((a) => a.kind === 'skybox')
      .map((a) => skyboxFromRegistryEntry(a));
    setPreviewSkyLibrary(definitions, (imageAssetId) => {
      const image = findAsset(registry, imageAssetId);
      return image?.kind === 'texture' ? publicAssetUrl(image.path) : null;
    });
  }, [registry]);

  return {
    queryAssets,
    getTextureUrl,
    getAudioUrl,
    getTextureAsset,
    getMeshBoundsMeters,
    getMeshBoundsCenterMeters,
    getMeshUrl,
    getSkyboxDefinition,
  };
}
