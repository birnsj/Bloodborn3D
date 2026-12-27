// Part of AssetBrowserProvider, grouped by concern. Called once from AssetBrowserContext.jsx.
import { useCallback } from 'react';
import { normalizeRegistry } from '../../../assets/AssetRegistry.js';
import {
  fetchAssetRegistry,
  importMeshFile,
  importTextureFile,
  publicAssetUrl,
  replaceTextureFile,
  storeMeshSourceOriginal,
  patchMeshAssetMeta,
  patchTextureAssetMeta,
  renameAsset,
  uploadMeshPreview,
} from '../../../io/assetFileApi.js';
import {
  convertMeshFileToGlb,
  extensionOf,
  isSupportedMeshImportName,
  formatFromFileName,
} from '../../../assets/meshFormatIO.js';
import { invalidateTextureCacheMatching } from '../../../runtime/materialFactory.js';
import { enqueueMeshThumbnailBake } from '../meshThumbnailBake.js';

export function useAssetImports({
  materialCacheRef,
  setRegistry,
  setRevision,
  setStatus,
  notify,
  selectAsset,
}) {
  const importTexture = useCallback(async (file, options = {}) => {
    setStatus(`Importing texture ${file.name}…`);
    const result = await importTextureFile(file, options);
    materialCacheRef.current = { ...materialCacheRef.current };
    setRegistry(normalizeRegistry(result.registry));
    setRevision((r) => r + 1);
    if (options.select !== false) selectAsset(result.asset.id);
    if (options.notify !== false) notify(`Imported texture ${result.asset.name}`);
    return result.asset;
  }, [notify, setStatus, selectAsset, setRevision, setRegistry, materialCacheRef]);

  const replaceTexture = useCallback(async (id, file) => {
    setStatus(`Updating texture ${id}…`);
    const result = await replaceTextureFile(id, file);
    const pathFrag = result.asset?.path || id;
    await invalidateTextureCacheMatching(pathFrag);
    setRegistry(normalizeRegistry(result.registry));
    setRevision((r) => r + 1);
    return result.asset;
  }, [setStatus, setRevision, setRegistry]);

  const importMesh = useCallback(async (file, importOptions = {}) => {
    if (!file?.name) throw new Error('No mesh file');
    if (!isSupportedMeshImportName(file.name)) {
      throw new Error(`Unsupported mesh format: ${file.name}`);
    }
    setStatus(`Importing mesh ${file.name}…`);
    const sourceFormat = formatFromFileName(file.name);
    const ext = extensionOf(file.name);
    let uploadBlob = file;
    let uploadName = file.name;
    let meta = {};
    let warnings = [];

    // Normalize foreign formats to GLB for the production pipeline; keep source bytes.
    if (sourceFormat && sourceFormat !== 'glb' && sourceFormat !== 'gltf') {
      setStatus(`Converting ${sourceFormat.toUpperCase()} → GLB…`);
      const converted = await convertMeshFileToGlb(file);
      warnings = converted.warnings || [];
      uploadBlob = new Blob([converted.glb], { type: 'model/gltf-binary' });
      uploadName = `${file.name.replace(/\.[^.]+$/, '') || 'import'}.glb`;
      meta = {
        sourceFormat,
        sourceOriginalName: file.name,
        importWarnings: warnings,
        triangles: converted.stats?.triangles,
        vertices: converted.stats?.vertices,
        meshCount: converted.stats?.meshCount,
        materialCount: converted.stats?.materialCount,
        boundingBoxMeters: converted.stats?.boundingBoxMeters,
        relationship: 'source',
        normalizedTo: 'glb',
      };
    } else {
      meta = { sourceFormat: sourceFormat || 'glb', relationship: 'source' };
    }

    const result = await importMeshFile(uploadBlob, {
      fileName: uploadName,
      assetName: file.name.replace(/\.[^.]+$/, '') || 'Mesh',
      meta,
      folder: importOptions.folder || null,
      tags: sourceFormat && sourceFormat !== 'glb' ? ['imported', sourceFormat] : ['imported'],
    });
    setRegistry(normalizeRegistry(result.registry));
    setRevision((r) => r + 1);
    selectAsset(result.asset.id);

    if (sourceFormat && sourceFormat !== 'glb' && sourceFormat !== 'gltf') {
      try {
        const stored = await storeMeshSourceOriginal(result.asset.id, file, { extension: ext });
        setRegistry(normalizeRegistry(stored.registry));
      } catch (err) {
        console.warn('[BloodBound] source original store failed', err);
      }
    }

    const warnSuffix = warnings.length ? ` (${warnings.length} format note${warnings.length > 1 ? 's' : ''})` : '';
    notify(`Imported mesh ${result.asset.name}${warnSuffix}`);
    void enqueueMeshThumbnailBake(result.asset, uploadMeshPreview, publicAssetUrl)
      .then(async (baked) => {
        if (!baked) return;
        if (baked.registry) {
          setRegistry(normalizeRegistry(baked.registry));
        } else {
          try {
            const data = await fetchAssetRegistry();
            setRegistry(normalizeRegistry(data));
          } catch {
            /* ignore */
          }
        }
        setRevision((r) => r + 1);
      });
    return result.asset;
  }, [notify, setStatus, selectAsset, setRevision, setRegistry]);

  /**
   * Register a derived GLB (simplified / LOD) without overwriting the source asset.
   */
  const importDerivedMeshGlb = useCallback(async (glbBuffer, {
    name = 'Derived Mesh',
    sourceAssetId = null,
    meta = {},
    tags = ['derived'],
    folder = null,
  } = {}) => {
    const blob = new Blob([glbBuffer], { type: 'model/gltf-binary' });
    const result = await importMeshFile(blob, {
      fileName: `${name}.glb`,
      assetName: name,
      tags,
      folder: folder || 'Project Content/Meshes',
      meta: {
        relationship: 'derived',
        derivedFrom: sourceAssetId,
        ...meta,
      },
    });
    setRegistry(normalizeRegistry(result.registry));
    setRevision((r) => r + 1);
    void enqueueMeshThumbnailBake(result.asset, uploadMeshPreview, publicAssetUrl);
    return result.asset;
  }, [setRevision, setRegistry]);

  const updateMeshMeta = useCallback(async (assetId, metaPatch) => {
    const result = await patchMeshAssetMeta(assetId, metaPatch);
    setRegistry(normalizeRegistry(result.registry));
    setRevision((r) => r + 1);
    return result.asset;
  }, [setRevision, setRegistry]);

  const updateTextureMeta = useCallback(async (assetId, metaPatch) => {
    const result = await patchTextureAssetMeta(assetId, metaPatch);
    setRegistry(normalizeRegistry(result.registry));
    setRevision((r) => r + 1);
    // Sampler changes: invalidate only this asset's cache keys (not every texture).
    const pathFrag = result.asset?.path || assetId;
    await invalidateTextureCacheMatching(pathFrag);
    return result.asset;
  }, [setRevision, setRegistry]);

  /** Display-name rename (id and disk path unchanged). Levels use Rename Level…. */
  const renameAssetDisplayName = useCallback(async (assetId, name) => {
    const result = await renameAsset(assetId, name);
    setRegistry(normalizeRegistry(result.registry));
    setRevision((r) => r + 1);
    return result.asset;
  }, [setRevision, setRegistry]);

  return {
    importTexture,
    replaceTexture,
    importMesh,
    importDerivedMeshGlb,
    updateMeshMeta,
    updateTextureMeta,
    renameAssetDisplayName,
  };
}
