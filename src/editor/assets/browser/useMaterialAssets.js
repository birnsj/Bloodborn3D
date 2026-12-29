// Part of AssetBrowserProvider, grouped by concern. Called once from AssetBrowserContext.jsx.
import { useCallback } from 'react';
import {
  normalizeRegistry,
  findAsset,
} from '../../../assets/AssetRegistry.js';
import { normalizeMaterialDefinition } from '../../../materials/MaterialDefinition.js';
import { isMaterialInstance, resolveMaterialInstance } from '../../../materials/materialInstance.js';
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
import {
  forgetSharedMaterialDefinition,
  loadMaterialDefinition,
  peekSharedMaterialDefinition,
  rememberSharedMaterialDefinition,
} from './useRegistryRefresh.js';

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
    const shared = peekSharedMaterialDefinition(id);
    if (shared) {
      materialCacheRef.current[id] = shared;
      setMaterialDefs((prev) => ({ ...prev, [id]: shared }));
      return shared;
    }
    const entry = findAsset(registry, id) || { id, updatedAt: 0 };
    const def = await loadMaterialDefinition(entry);
    if (def) {
      materialCacheRef.current[id] = def;
      setMaterialDefs((prev) => ({ ...prev, [id]: def }));
    }
    return def;
  }, [registry, setMaterialDefs, materialCacheRef]);

  // What the renderer, previews and thumbnails use: an instance flattened with its parent.
  // getMaterialDefinition stays the raw asset so the editors can see and save overrides.
  const getEffectiveMaterialDefinition = useCallback(async (id) => {
    const raw = await getMaterialDefinition(id);
    if (!isMaterialInstance(raw)) return raw;
    const parent = await getMaterialDefinition(raw.parentId);
    return resolveMaterialInstance(raw, parent).definition;
  }, [getMaterialDefinition]);

  const createNewMaterial = useCallback(async (partial = {}) => {
    setStatus('Creating material…');
    const result = await createMaterial(partial);
    const def = normalizeMaterialDefinition(result.definition);
    if (def) {
      materialCacheRef.current[def.id] = def;
      rememberSharedMaterialDefinition(def);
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
      void getEffectiveMaterialDefinition(def.id).then((effective) => enqueueMaterialThumbnailBake(
        result.asset,
        effective || def,
        uploadMaterialPreview,
        resolveTexUrl,
        { force: true },
      )).then(async (baked) => {
        if (!baked) return;
        if (baked.definition) {
          const nextDef = normalizeMaterialDefinition(baked.definition);
          if (nextDef) {
            materialCacheRef.current[nextDef.id] = nextDef;
            rememberSharedMaterialDefinition(nextDef);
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
  }, [getTextureUrl, getEffectiveMaterialDefinition, notify, setStatus, selectAsset, setRevision, setMaterialDefs, setRegistry, materialCacheRef]);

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

  // A new instance of a standalone material. An instance cannot be a parent, so an instance source is refused.
  const createMaterialInstanceOf = useCallback(async (parentId) => {
    const parent = await getMaterialDefinition(parentId);
    if (!parent) throw new Error('Parent material not found');
    if (isMaterialInstance(parent)) {
      throw new Error('An instance cannot be a parent. Create the instance from its parent material.');
    }
    setStatus(`Creating instance of ${parent.name}…`);
    return createNewMaterial({ name: `${parent.name} Instance`, parentId, overrides: {} });
  }, [getMaterialDefinition, createNewMaterial, setStatus]);

  const saveMaterialDefinition = useCallback(async (id, partial) => {
    const result = await updateMaterial(id, partial);
    const def = normalizeMaterialDefinition(result.definition);
    if (def) {
      materialCacheRef.current[def.id] = def;
      rememberSharedMaterialDefinition(def);
      setMaterialDefs((prev) => ({ ...prev, [def.id]: def }));
    }
    setRegistry(normalizeRegistry(result.registry));
    setRevision((r) => r + 1);
    notify(`Updated material ${result.asset.name}`);
    void getEffectiveMaterialDefinition(def.id).then((effective) => enqueueMaterialThumbnailBake(
      result.asset,
      effective || def,
      uploadMaterialPreview,
      getTextureUrl,
      { force: true },
    )).then(async (baked) => {
      if (!baked) return;
      if (baked.definition) {
        const nextDef = normalizeMaterialDefinition(baked.definition);
        if (nextDef) {
          materialCacheRef.current[nextDef.id] = nextDef;
          rememberSharedMaterialDefinition(nextDef);
          setMaterialDefs((prev) => ({ ...prev, [nextDef.id]: nextDef }));
        }
      }
      if (baked.registry) {
        setRegistry(normalizeRegistry(baked.registry));
      }
      setRevision((r) => r + 1);
    });
    // The server re-baked the CPU previews of this material's instances; give each the studio thumbnail too.
    for (const depId of result.dependents || []) {
      const depEntry = findAsset(result.registry, depId);
      if (!depEntry) continue;
      void getEffectiveMaterialDefinition(depId).then((effective) => (
        effective
          ? enqueueMaterialThumbnailBake(depEntry, effective, uploadMaterialPreview, getTextureUrl, { force: true })
          : null
      )).then((baked) => {
        if (baked?.registry) setRegistry(normalizeRegistry(baked.registry));
        setRevision((r) => r + 1);
      });
    }
    return def;
  }, [getTextureUrl, getEffectiveMaterialDefinition, notify, setRevision, setMaterialDefs, setRegistry, materialCacheRef]);

  return {
    getMaterialDefinition,
    getEffectiveMaterialDefinition,
    createNewMaterial,
    duplicateMaterial,
    createMaterialInstanceOf,
    saveMaterialDefinition,
    forgetMaterialCache: (id) => {
      if (id) delete materialCacheRef.current[id];
      forgetSharedMaterialDefinition(id);
    },
  };
}
