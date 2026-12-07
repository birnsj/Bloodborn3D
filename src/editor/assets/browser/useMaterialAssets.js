// Part of AssetBrowserProvider, grouped by concern. Called once from AssetBrowserContext.jsx.
import { useCallback } from 'react';
import {
  normalizeRegistry,
  findAsset,
} from '../../../assets/AssetRegistry.js';
import { normalizeMaterialDefinition } from '../../../materials/MaterialDefinition.js';
import { materialDraftForDuplicate } from '../../materials/materialDraft.js';
import {
  createMaterial,
  fetchAssetRegistry,
  fetchMaterialDefinition,
  publicAssetUrl,
  updateMaterial,
  uploadMaterialPreview,
} from '../../../io/assetFileApi.js';
import { enqueueMaterialThumbnailBake } from '../materialThumbnailBake.js';

export function useMaterialAssets({
  registry,
  materialCacheRef,
  setMaterialDefs,
  setRegistry,
  setRevision,
  setStatus,
  notify,
  selectAsset,
  getTextureUrl,
}) {
  const getMaterialDefinition = useCallback(async (id) => {
    if (!id) return null;
    if (materialCacheRef.current[id]) return materialCacheRef.current[id];
    try {
      let def;
      try {
        def = normalizeMaterialDefinition(await fetchMaterialDefinition(id));
      } catch {
        const entry = findAsset(registry, id);
        if (!entry?.path) return null;
        const res = await fetch(`/assets/${entry.path}`);
        if (!res.ok) return null;
        def = normalizeMaterialDefinition(await res.json());
      }
      if (def) {
        materialCacheRef.current[id] = def;
        setMaterialDefs((prev) => ({ ...prev, [id]: def }));
      }
      return def;
    } catch {
      return null;
    }
  }, [registry, setMaterialDefs, materialCacheRef]);

  const createNewMaterial = useCallback(async (partial = {}) => {
    setStatus('Creating material…');
    const result = await createMaterial(partial);
    const def = normalizeMaterialDefinition(result.definition);
    if (def) {
      materialCacheRef.current[def.id] = def;
      setMaterialDefs((prev) => ({ ...prev, [def.id]: def }));
    }
    setRegistry(normalizeRegistry(result.registry));
    setRevision((r) => r + 1);
    selectAsset(result.asset.id);
    notify(`Created material ${result.asset.name}`);
    // Overwrite CPU placeholder with studio-IBL WebGL thumb (matches detail preview).
    if (def) {
      const resolveTexUrl = (texId) => {
        const entry = result.registry?.assets?.find((a) => a.id === texId && a.kind === 'texture');
        if (!entry) return getTextureUrl(texId);
        const base = publicAssetUrl(entry.path);
        if (!base) return null;
        const v = Number(entry.updatedAt) || 0;
        const sep = base.includes('?') ? '&' : '?';
        return `${base}${sep}v=${v}`;
      };
      void enqueueMaterialThumbnailBake(
        result.asset,
        def,
        uploadMaterialPreview,
        resolveTexUrl,
        { force: true },
      ).then(async (baked) => {
        if (!baked) return;
        if (baked.definition) {
          const nextDef = normalizeMaterialDefinition(baked.definition);
          if (nextDef) {
            materialCacheRef.current[nextDef.id] = nextDef;
            setMaterialDefs((prev) => ({ ...prev, [nextDef.id]: nextDef }));
          }
        }
        if (baked.registry) {
          setRegistry(normalizeRegistry(baked.registry));
        } else {
          try {
            setRegistry(normalizeRegistry(await fetchAssetRegistry()));
          } catch {
            /* ignore */
          }
        }
        setRevision((r) => r + 1);
      });
    }
    return { asset: result.asset, definition: def };
  }, [getTextureUrl, notify, setStatus, selectAsset, setRevision, setMaterialDefs, setRegistry, materialCacheRef]);

  const duplicateMaterial = useCallback(async (id) => {
    const source = await (async () => {
      if (materialCacheRef.current[id]) return materialCacheRef.current[id];
      return normalizeMaterialDefinition(await fetchMaterialDefinition(id));
    })();
    const payload = materialDraftForDuplicate(source);
    if (!payload) throw new Error('Cannot duplicate material');
    setStatus(`Duplicating ${source.name}…`);
    return createNewMaterial(payload);
  }, [createNewMaterial, setStatus, materialCacheRef]);

  const saveMaterialDefinition = useCallback(async (id, partial) => {
    const result = await updateMaterial(id, partial);
    const def = normalizeMaterialDefinition(result.definition);
    if (def) {
      materialCacheRef.current[def.id] = def;
      setMaterialDefs((prev) => ({ ...prev, [def.id]: def }));
    }
    setRegistry(normalizeRegistry(result.registry));
    setRevision((r) => r + 1);
    notify(`Updated material ${result.asset.name}`);
    void enqueueMaterialThumbnailBake(
      result.asset,
      def,
      uploadMaterialPreview,
      getTextureUrl,
      { force: true },
    ).then(async (baked) => {
      if (!baked) return;
      if (baked.definition) {
        const nextDef = normalizeMaterialDefinition(baked.definition);
        if (nextDef) {
          materialCacheRef.current[nextDef.id] = nextDef;
          setMaterialDefs((prev) => ({ ...prev, [nextDef.id]: nextDef }));
        }
      }
      if (baked.registry) {
        setRegistry(normalizeRegistry(baked.registry));
      }
      setRevision((r) => r + 1);
    });
    return def;
  }, [getTextureUrl, notify, setRevision, setMaterialDefs, setRegistry, materialCacheRef]);

  return {
    getMaterialDefinition,
    createNewMaterial,
    duplicateMaterial,
    saveMaterialDefinition,
  };
}
