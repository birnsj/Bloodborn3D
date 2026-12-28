// Part of AssetBrowserProvider, grouped by concern. Called once from AssetBrowserContext.jsx.
import { useCallback } from 'react';
import {
  normalizeRegistry,
  findAsset,
} from '../../../assets/AssetRegistry.js';
import {
  createPrefab,
  fetchAssetRegistry,
  fetchPrefabDefinition,
  publicAssetUrl,
  updatePrefab,
  uploadPrefabPreview,
} from '../../../io/assetFileApi.js';
import {
  normalizePrefabDefinition,
  prefabDefinitionForDuplicate,
} from '../../../prefabs/PrefabDefinition.js';
import { enqueuePrefabThumbnailBake } from '../prefabThumbnailBake.js';

export function usePrefabAssets({
  registry,
  revision,
  prefabDefs,
  prefabCacheRef,
  setPrefabDefs,
  setRegistry,
  setRevision,
  setStatus,
  notify,
  selectAsset,
}) {
  const getPrefabDefinition = useCallback(async (id) => {
    if (!id) return null;
    if (prefabCacheRef.current[id]) return prefabCacheRef.current[id];
    try {
      let def;
      try {
        def = normalizePrefabDefinition(await fetchPrefabDefinition(id));
      } catch {
        const entry = findAsset(registry, id);
        if (!entry?.path) return null;
        const res = await fetch(`/assets/${entry.path}`);
        if (!res.ok) return null;
        def = normalizePrefabDefinition(await res.json());
      }
      if (def) {
        prefabCacheRef.current[id] = def;
        setPrefabDefs((prev) => ({ ...prev, [id]: def }));
      }
      return def;
    } catch {
      return null;
    }
  }, [registry, prefabCacheRef, setPrefabDefs]);

  const getPrefabDefinitionSync = useCallback((id) => {
    return prefabCacheRef.current[id] || prefabDefs[id] || null;
  }, [prefabDefs, revision, prefabCacheRef]);

  const savePrefabDefinition = useCallback(async (definition) => {
    const normalized = normalizePrefabDefinition(definition);
    if (!normalized) throw new Error('Invalid prefab definition');
    const existing = findAsset(registry, normalized.id);
    let result;
    if (existing?.kind === 'prefab') {
      result = await updatePrefab(normalized.id, normalized);
    } else {
      result = await createPrefab(normalized);
    }
    const def = normalizePrefabDefinition(result.definition);
    if (def) {
      prefabCacheRef.current[def.id] = def;
      setPrefabDefs((prev) => ({ ...prev, [def.id]: def }));
    }
    setRegistry(normalizeRegistry(result.registry));
    setRevision((r) => r + 1);
    selectAsset(result.asset.id);
    notify(`Saved prefab ${result.asset.name}`);
    if (result.asset && def && !result.asset.meta?.previewPath) {
      const resolveMeshUrl = (meshAssetId) => {
        const mesh = findAsset(result.registry, meshAssetId);
        return mesh?.kind === 'mesh' ? publicAssetUrl(mesh.path) : null;
      };
      void enqueuePrefabThumbnailBake(
        result.asset,
        def,
        uploadPrefabPreview,
        resolveMeshUrl,
      ).then(async () => {
        try {
          const data = await fetchAssetRegistry();
          setRegistry(normalizeRegistry(data));
          setRevision((r) => r + 1);
        } catch {
          /* ignore */
        }
      });
    }
    return { asset: result.asset, definition: def };
  }, [registry, notify, selectAsset, prefabCacheRef, setRegistry, setPrefabDefs, setRevision]);

  const duplicatePrefab = useCallback(async (id) => {
    const source = await getPrefabDefinition(id);
    if (!source) throw new Error('Prefab not found');
    const payload = prefabDefinitionForDuplicate(source);
    if (!payload) throw new Error('Cannot duplicate prefab');
    setStatus(`Duplicating ${source.name}…`);
    const entry = findAsset(registry, id);
    const result = await createPrefab({
      ...payload,
      folder: entry?.folder || 'Prefabs',
    });
    const def = normalizePrefabDefinition(result.definition);
    if (def) {
      prefabCacheRef.current[def.id] = def;
      setPrefabDefs((prev) => ({ ...prev, [def.id]: def }));
    }
    setRegistry(normalizeRegistry(result.registry));
    setRevision((r) => r + 1);
    selectAsset(result.asset.id);
    notify(`Duplicated prefab ${result.asset.name}`);
    return { asset: result.asset, definition: def };
  }, [getPrefabDefinition, registry, notify, setStatus, selectAsset, prefabCacheRef, setRegistry, setPrefabDefs, setRevision]);

  return {
    getPrefabDefinition,
    getPrefabDefinitionSync,
    savePrefabDefinition,
    duplicatePrefab,
    forgetPrefabCache: (id) => {
      if (id) delete prefabCacheRef.current[id];
    },
  };
}
