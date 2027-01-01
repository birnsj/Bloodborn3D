// Part of AssetBrowserProvider, grouped by concern. Called once from AssetBrowserContext.jsx.
import { useCallback } from 'react';
import {
  normalizeRegistry,
  findAsset,
  folderForKind,
} from '../../../assets/AssetRegistry.js';
import {
  createPrefab,
  fetchAssetRegistry,
  publicAssetUrl,
  updatePrefab,
  uploadPrefabPreview,
} from '../../../io/assetFileApi.js';
import {
  normalizePrefabDefinition,
  prefabDefinitionForDuplicate,
} from '../../../prefabs/PrefabDefinition.js';
import { enqueuePrefabThumbnailBake } from '../prefabThumbnailBake.js';
import {
  forgetSharedPrefabDefinition,
  loadPrefabDefinition,
  peekSharedPrefabDefinition,
  rememberSharedPrefabDefinition,
} from './useRegistryRefresh.js';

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
    const shared = peekSharedPrefabDefinition(id);
    if (shared) {
      prefabCacheRef.current[id] = shared;
      setPrefabDefs((prev) => ({ ...prev, [id]: shared }));
      return shared;
    }
    const entry = findAsset(registry, id) || { id, updatedAt: 0 };
    const def = await loadPrefabDefinition(entry);
    if (def) {
      prefabCacheRef.current[id] = def;
      setPrefabDefs((prev) => ({ ...prev, [id]: def }));
    }
    return def;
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
      // Updates merge with the file on disk. An omitted Health or Player block would survive;
      // null tells normalize to drop it so a cleared Health or Remove Player can save.
      result = await updatePrefab(
        normalized.id,
        {
          ...normalized,
          health: normalized.health ?? null,
          player: normalized.player ?? null,
          enemy: normalized.enemy ?? null,
        },
      );
    } else {
      result = await createPrefab({
        ...normalized,
        folder: folderForKind('prefab'),
      });
    }
    const def = normalizePrefabDefinition(result.definition);
    if (def) {
      prefabCacheRef.current[def.id] = def;
      rememberSharedPrefabDefinition(def);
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
      folder: entry?.folder || folderForKind('prefab'),
    });
    const def = normalizePrefabDefinition(result.definition);
    if (def) {
      prefabCacheRef.current[def.id] = def;
      rememberSharedPrefabDefinition(def);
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
      forgetSharedPrefabDefinition(id);
    },
  };
}
