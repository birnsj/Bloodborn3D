// Part of AssetBrowserProvider, grouped by concern. Called once from AssetBrowserContext.jsx.
import { useCallback, useMemo } from 'react';
import { ASSET_KINDS } from '../../../assets/AssetRegistry.js';
import {
  emptyMaterialLibrary,
  normalizeMaterialLibrary,
} from '../../../assets/materialLibraryLayout.js';
import {
  emptyTextureLibrary,
  normalizeTextureLibrary,
} from '../../../assets/textureLibraryLayout.js';
import {
  saveMaterialLibrary,
  saveTextureLibrary,
} from '../../../io/assetFileApi.js';
import { normalizeRegistryWithContentCategories } from './registryHelpers.js';

export function useAssetLibraries({
  registry,
  setRegistry,
  setRevision,
}) {
  const materialLibrary = useMemo(() => {
    const materialIds = (registry?.assets || [])
      .filter((a) => a?.kind === ASSET_KINDS.material)
      .map((a) => a.id);
    return normalizeMaterialLibrary(registry?.materialLibrary, materialIds);
  }, [registry]);

  const setMaterialLibraryLayout = useCallback(async (nextLayout) => {
    const materialIds = (registry?.assets || [])
      .filter((a) => a?.kind === ASSET_KINDS.material)
      .map((a) => a.id);
    const normalized = normalizeMaterialLibrary(
      nextLayout || emptyMaterialLibrary(),
      materialIds,
    );
    try {
      const result = await saveMaterialLibrary(normalized);
      setRegistry(normalizeRegistryWithContentCategories({
        ...registry,
        materialLibrary: result.materialLibrary || normalized,
      }));
      setRevision((r) => r + 1);
      return result.materialLibrary || normalized;
    } catch (err) {
      if (/failed:\s*404|Failed to fetch|Material library save failed:\s*5/i.test(String(err.message || ''))) {
        setRegistry(normalizeRegistryWithContentCategories({
          ...registry,
          materialLibrary: normalized,
        }));
        setRevision((r) => r + 1);
        return normalized;
      }
      throw err;
    }
  }, [registry, setRevision, setRegistry]);

  const textureLibrary = useMemo(() => {
    const textureIds = (registry?.assets || [])
      .filter((a) => a?.kind === ASSET_KINDS.texture)
      .map((a) => a.id);
    return normalizeTextureLibrary(registry?.textureLibrary, textureIds);
  }, [registry]);

  const setTextureLibraryLayout = useCallback(async (nextLayout) => {
    const textureIds = (registry?.assets || [])
      .filter((a) => a?.kind === ASSET_KINDS.texture)
      .map((a) => a.id);
    const normalized = normalizeTextureLibrary(
      nextLayout || emptyTextureLibrary(),
      textureIds,
    );
    try {
      const result = await saveTextureLibrary(normalized);
      setRegistry(normalizeRegistryWithContentCategories({
        ...registry,
        textureLibrary: result.textureLibrary || normalized,
      }));
      setRevision((r) => r + 1);
      return result.textureLibrary || normalized;
    } catch (err) {
      if (/failed:\s*404|Failed to fetch|Texture library save failed:\s*5/i.test(String(err.message || ''))) {
        setRegistry(normalizeRegistryWithContentCategories({
          ...registry,
          textureLibrary: normalized,
        }));
        setRevision((r) => r + 1);
        return normalized;
      }
      throw err;
    }
  }, [registry, setRevision, setRegistry]);

  return {
    materialLibrary,
    setMaterialLibraryLayout,
    textureLibrary,
    setTextureLibraryLayout,
  };
}
