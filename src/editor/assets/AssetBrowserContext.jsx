import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  ASSET_DRAG_MIME,
  ASSET_DRAG_MIME_MATERIAL,
  ASSET_DRAG_MIME_TEXTURE,
  ASSET_DRAG_MIME_LENSFLARE,
  ASSET_DRAG_MIME_CONTROLLER,
  ASSET_DRAG_MIME_SKYBOX,
  getCatalogAsset,
  listCatalogAssets,
} from '../../assets/assetCatalog.js';
import { ASSET_KINDS, normalizeRegistry, findAsset } from '../../assets/AssetRegistry.js';
import {
  applyFolderOp,
  buildFolderTree,
  ensureDefaultContentCategory,
  normalizeContentFolderList,
} from '../../assets/contentFolders.js';
import {
  emptyMaterialLibrary,
  normalizeMaterialLibrary,
} from '../../assets/materialLibraryLayout.js';
import {
  emptyTextureLibrary,
  normalizeTextureLibrary,
} from '../../assets/textureLibraryLayout.js';
import {
  applyListMultiSelect,
  listSelectModifiers,
} from '../selection/listMultiSelect.js';
import { normalizeMaterialDefinition } from '../../materials/MaterialDefinition.js';
import { materialDraftForDuplicate } from '../materials/materialDraft.js';
import {
  normalizeLensflareDefinition,
  lensflareDefinitionForDuplicate,
} from '../../lensflare/LensflareDefinition.js';
import {
  skyboxDefinitionForDuplicate,
  skyboxFromRegistryEntry,
} from '../../skybox/SkyboxDefinition.js';
import { setPreviewSkyLibrary } from '../../runtime/previewSky.js';
import {
  createMaterial,
  createLensflare,
  createSkybox,
  updateSkybox,
  createController,
  createPrefab,
  fetchAssetRegistry,
  fetchLensflareDefinition,
  fetchControllerDefinition,
  fetchMaterialDefinition,
  fetchPrefabDefinition,
  importMeshFile,
  importTextureFile,
  publicAssetUrl,
  replaceTextureFile,
  storeMeshSourceOriginal,
  patchMeshAssetMeta,
  patchTextureAssetMeta,
  renameAsset,
  duplicateBinaryAsset,
  runAssetFolderOp,
  saveMaterialLibrary,
  saveTextureLibrary,
  updateLensflare,
  updateController,
  updateMaterial,
  updatePrefab,
  uploadMaterialPreview,
  uploadMeshPreview,
  uploadPrefabPreview,
} from '../../io/assetFileApi.js';
import {
  normalizePlayControllerDefinition,
  playControllerDefinitionForDuplicate,
} from '../../assets/playControllerAssets.js';

function normalizeRegistryWithContentCategories(raw) {
  const next = normalizeRegistry(raw);
  const folders = normalizeContentFolderList(next.folders, next.assets || []);
  const ensured = ensureDefaultContentCategory(folders, next.folderMeta || {});
  return {
    ...next,
    folders: ensured.folders,
    folderMeta: ensured.folderMeta,
  };
}
import {
  convertMeshFileToGlb,
  extensionOf,
  isSupportedMeshImportName,
  formatFromFileName,
} from '../../assets/meshFormatIO.js';
import { invalidateTextureCacheMatching } from '../../runtime/materialFactory.js';
import {
  normalizePrefabDefinition,
  prefabDefinitionForDuplicate,
} from '../../prefabs/PrefabDefinition.js';
import {
  assetKindSupportsDuplicate,
} from '../../assets/duplicateAsset.js';
import { useEditorDialogs } from '../../ui/dialogs/EditorDialogContext.jsx';
import { reportEditorMessage } from '../../ui/dialogs/reportEditorMessage.js';
import {
  enqueueMeshThumbnailBake,
  enqueueMissingMeshThumbnails,
} from './meshThumbnailBake.js';
import {
  enqueueMaterialThumbnailBake,
  enqueueMissingMaterialThumbnails,
} from './materialThumbnailBake.js';
import {
  enqueueMissingPrefabThumbnails,
  enqueuePrefabThumbnailBake,
} from './prefabThumbnailBake.js';

const AssetBrowserContext = createContext(null);

/**
 * Shared Content Browser ↔ Asset Viewer state + project asset registry.
 * Independent of GameRuntime / level world, but provides resolvers for it.
 */
export function AssetBrowserProvider({ children }) {
  const dialogs = useEditorDialogs();
  const [registry, setRegistry] = useState(() => normalizeRegistryWithContentCategories({ assets: [] }));
  // The registry as last rendered. refreshRegistry notes it at the start, so it can tell whether
  // a save landed while it was reading (see the commit in refreshRegistry).
  const registryRef = useRef(registry);
  useEffect(() => {
    registryRef.current = registry;
  }, [registry]);
  const [materialDefs, setMaterialDefs] = useState({});
  const [prefabDefs, setPrefabDefs] = useState({});
  const [selectedAssetIds, setSelectedAssetIds] = useState([]);
  const assetSelectionAnchorRef = useRef(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [status, setStatusState] = useState('');
  const [revision, setRevision] = useState(0);
  const materialCacheRef = useRef({});
  const prefabCacheRef = useRef({});

  const setAssetAnchor = useCallback((id) => {
    assetSelectionAnchorRef.current = id || null;
  }, []);

  const setStatus = useCallback((message) => {
    setStatusState(String(message ?? ''));
  }, []);

  const notify = useCallback((message, options = {}) => {
    // Default: status bar + dialog only when the message is not a quiet routine update.
    // Pass `{ dialog: true }` to force, or `{ dialog: false }` for status-only.
    reportEditorMessage(setStatusState, dialogs, message, options);
  }, [dialogs]);

  const refreshRegistry = useCallback(async () => {
    const registryAtStart = registryRef.current;
    try {
      let data;
      try {
        data = await fetchAssetRegistry();
      } catch {
        // Production / preview: read static registry (import API is serve-only).
        const res = await fetch('/assets/registry.json');
        if (!res.ok) throw new Error(`Failed to load static registry: ${res.status}`);
        data = await res.json();
      }
      const next = normalizeRegistryWithContentCategories(data);

      // Prefetch material definitions before bumping revision so SceneView
      // resync (driven by assetRevision) reads the updated cache. Re-fetch when
      // the registry entry is newer than the cached definition (external API edits).
      const mats = next.assets.filter((a) => a.kind === 'material');
      const defs = { ...materialCacheRef.current };
      await Promise.all(mats.map(async (m) => {
        const cached = defs[m.id];
        if (cached && Number(cached.updatedAt) >= Number(m.updatedAt || 0)) return;
        try {
          let def;
          try {
            def = normalizeMaterialDefinition(await fetchMaterialDefinition(m.id));
          } catch {
            const res = await fetch(`/assets/${m.path}`);
            if (!res.ok) return;
            def = normalizeMaterialDefinition(await res.json());
          }
          if (def) defs[m.id] = def;
        } catch {
          /* ignore missing */
        }
      }));
      materialCacheRef.current = defs;
      setMaterialDefs({ ...defs });

      const prefabs = next.assets.filter((a) => a.kind === 'prefab');
      const pdefs = { ...prefabCacheRef.current };
      await Promise.all(prefabs.map(async (p) => {
        if (pdefs[p.id]) return;
        try {
          let def;
          try {
            def = normalizePrefabDefinition(await fetchPrefabDefinition(p.id));
          } catch {
            const res = await fetch(`/assets/${p.path}`);
            if (!res.ok) return;
            def = normalizePrefabDefinition(await res.json());
          }
          if (def) pdefs[p.id] = def;
        } catch {
          /* ignore */
        }
      }));
      prefabCacheRef.current = pdefs;
      setPrefabDefs({ ...pdefs });

      // A save that landed while this refresh was reading is newer than `next`. The updater
      // runs after any write already queued, so it sees that save and keeps it. The next
      // refresh (focus, or the next save) picks up anything else.
      setRegistry((current) => (current === registryAtStart ? next : current));
      setRevision((r) => r + 1);
      // Browser-only: bake PNG thumbs for meshes that still show the glyph.
      const missingThumbs = next.assets.some(
        (a) => a.kind === 'mesh' && !a.meta?.previewPath,
      );
      if (missingThumbs) {
        void enqueueMissingMeshThumbnails(next, uploadMeshPreview, publicAssetUrl)
          .then(async () => {
            try {
              const data = await fetchAssetRegistry();
              setRegistry(normalizeRegistry(data));
              setRevision((r) => r + 1);
            } catch {
              /* ignore — glyph thumbs remain until next refresh */
            }
          });
      }
      // Browser WebGL thumbs (studio IBL) — upgrades CPU/script spheres that lack metal look.
      const needsMaterialWebglThumbs = next.assets.some(
        (a) => a.kind === 'material' && (
          !a.meta?.previewPath
          || a.meta?.previewRenderer !== 'webgl'
          || a.meta?.previewStyle !== 'sphere-fill'
        ),
      );
      if (needsMaterialWebglThumbs) {
        const resolveTexUrl = (id) => {
          const entry = next.assets.find((a) => a.id === id && a.kind === 'texture');
          if (!entry) return null;
          const base = publicAssetUrl(entry.path);
          if (!base) return null;
          const v = Number(entry.updatedAt) || 0;
          const sep = base.includes('?') ? '&' : '?';
          return `${base}${sep}v=${v}`;
        };
        void enqueueMissingMaterialThumbnails(
          next,
          defs,
          uploadMaterialPreview,
          resolveTexUrl,
        )
          .then(async () => {
            try {
              const data = await fetchAssetRegistry();
              const refreshed = normalizeRegistry(data);
              setRegistry(refreshed);
              // Refresh material defs so previewPath + updatedAt stay in sync.
              const matDefs = { ...materialCacheRef.current };
              await Promise.all(
                refreshed.assets
                  .filter((a) => a.kind === 'material')
                  .map(async (m) => {
                    try {
                      const def = normalizeMaterialDefinition(await fetchMaterialDefinition(m.id));
                      if (def) matDefs[m.id] = def;
                    } catch {
                      /* ignore */
                    }
                  }),
              );
              materialCacheRef.current = matDefs;
              setMaterialDefs({ ...matDefs });
              setRevision((r) => r + 1);
            } catch {
              /* ignore — CPU spheres remain until next refresh */
            }
          });
      }
      const missingPrefabThumbs = next.assets.some(
        (a) => a.kind === 'prefab' && !a.meta?.previewPath,
      );
      if (missingPrefabThumbs) {
        const resolveMeshUrl = (meshAssetId) => {
          const mesh = next.assets.find((a) => a.id === meshAssetId && a.kind === 'mesh');
          return mesh ? publicAssetUrl(mesh.path) : null;
        };
        void enqueueMissingPrefabThumbnails(
          next,
          pdefs,
          uploadPrefabPreview,
          resolveMeshUrl,
        )
          .then(async () => {
            try {
              const data = await fetchAssetRegistry();
              setRegistry(normalizeRegistry(data));
              setRevision((r) => r + 1);
            } catch {
              /* ignore — badge thumbs remain until next refresh */
            }
          });
      }
      return next;
    } catch (err) {
      notify(`Asset registry: ${err.message}`);
      return null;
    }
  }, [notify]);

  useEffect(() => {
    refreshRegistry();
  }, [refreshRegistry]);

  // External tooling (scripts /api/assets import) writes registry on disk while the
  // editor is open. Refresh when the window regains focus so new textures/materials
  // resolve without requiring a full restart.
  useEffect(() => {
    const onFocus = () => {
      void refreshRegistry();
    };
    const onVisibility = () => {
      if (document.visibilityState === 'visible') onFocus();
    };
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [refreshRegistry]);

  // Primary selection = last selected id (Details / Materials / New Material).
  const selectedAssetId = selectedAssetIds.length
    ? selectedAssetIds[selectedAssetIds.length - 1]
    : null;

  const selectedAsset = useMemo(
    () => getCatalogAsset(registry, selectedAssetId, materialDefs, prefabDefs),
    [registry, selectedAssetId, materialDefs, prefabDefs, revision],
  );

  /** Replace selection with a single asset (or clear). */
  const selectAsset = useCallback((id) => {
    if (!id) {
      setSelectedAssetIds([]);
      setAssetAnchor(null);
      return;
    }
    setSelectedAssetIds([id]);
    setAssetAnchor(id);
  }, [setAssetAnchor]);

  /** Shift / Ctrl / Alt multi-select within an ordered visible list. */
  const selectAssetInList = useCallback((id, orderedIds, event) => {
    if (!id) {
      setSelectedAssetIds([]);
      setAssetAnchor(null);
      return;
    }
    const mods = listSelectModifiers(event);
    setSelectedAssetIds((prev) => {
      const next = applyListMultiSelect({
        orderedIds: orderedIds || [],
        selectedIds: prev,
        anchorId: assetSelectionAnchorRef.current,
        targetId: id,
        ...mods,
      });
      setAssetAnchor(next.anchorId);
      return next.selectedIds;
    });
  }, [setAssetAnchor]);

  const clearSelection = useCallback(() => {
    setSelectedAssetIds([]);
    setAssetAnchor(null);
  }, [setAssetAnchor]);

  const queryAssets = useCallback((folder) => {
    return listCatalogAssets(registry, {
      folder,
      query: searchQuery,
      materialDefs,
      prefabDefs,
    });
  }, [registry, searchQuery, materialDefs, prefabDefs, revision]);

  const beginAssetDrag = useCallback((event, asset) => {
    if (!asset) return;
    const kind = asset.kind || asset.type;
    const payload = JSON.stringify({
      id: asset.id,
      name: asset.name,
      type: asset.type,
      kind,
      folder: asset.folder,
    });
    event.dataTransfer.setData(ASSET_DRAG_MIME, payload);
    event.dataTransfer.setData('text/plain', asset.id);
    // Kind markers so dragover can detect without getData (empty until drop).
    if (kind === 'material') {
      event.dataTransfer.setData(ASSET_DRAG_MIME_MATERIAL, asset.id);
    }
    if (kind === 'texture') {
      event.dataTransfer.setData(ASSET_DRAG_MIME_TEXTURE, asset.id);
    }
    if (kind === 'lensflare') {
      event.dataTransfer.setData(ASSET_DRAG_MIME_LENSFLARE, asset.id);
    }
    if (kind === 'controller') {
      event.dataTransfer.setData(ASSET_DRAG_MIME_CONTROLLER, asset.id);
    }
    if (kind === 'skybox') {
      event.dataTransfer.setData(ASSET_DRAG_MIME_SKYBOX, asset.id);
    }
    // Viewport/slot drops use "copy"; Content Browser folder rows use "move" (relocates the file).
    event.dataTransfer.effectAllowed = 'copyMove';
  }, []);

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
  }, [registry]);

  const importTexture = useCallback(async (file, options = {}) => {
    setStatus(`Importing texture ${file.name}…`);
    const result = await importTextureFile(file, options);
    materialCacheRef.current = { ...materialCacheRef.current };
    setRegistry(normalizeRegistry(result.registry));
    setRevision((r) => r + 1);
    if (options.select !== false) selectAsset(result.asset.id);
    if (options.notify !== false) notify(`Imported texture ${result.asset.name}`);
    return result.asset;
  }, [notify, setStatus, selectAsset]);

  const replaceTexture = useCallback(async (id, file) => {
    setStatus(`Updating texture ${id}…`);
    const result = await replaceTextureFile(id, file);
    const pathFrag = result.asset?.path || id;
    await invalidateTextureCacheMatching(pathFrag);
    setRegistry(normalizeRegistry(result.registry));
    setRevision((r) => r + 1);
    return result.asset;
  }, [setStatus]);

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
  }, [notify, setStatus, selectAsset]);

  /**
   * Register a derived GLB (simplified / LOD) without overwriting the source asset.
   */
  const importDerivedMeshGlb = useCallback(async (glbBuffer, {
    name = 'Derived Mesh',
    sourceAssetId = null,
    meta = {},
    tags = ['derived'],
  } = {}) => {
    const blob = new Blob([glbBuffer], { type: 'model/gltf-binary' });
    const result = await importMeshFile(blob, {
      fileName: `${name}.glb`,
      assetName: name,
      tags,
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
  }, []);

  const updateMeshMeta = useCallback(async (assetId, metaPatch) => {
    const result = await patchMeshAssetMeta(assetId, metaPatch);
    setRegistry(normalizeRegistry(result.registry));
    setRevision((r) => r + 1);
    return result.asset;
  }, []);

  const updateTextureMeta = useCallback(async (assetId, metaPatch) => {
    const result = await patchTextureAssetMeta(assetId, metaPatch);
    setRegistry(normalizeRegistry(result.registry));
    setRevision((r) => r + 1);
    // Sampler changes: invalidate only this asset's cache keys (not every texture).
    const pathFrag = result.asset?.path || assetId;
    await invalidateTextureCacheMatching(pathFrag);
    return result.asset;
  }, []);

  /** Display-name rename (id and disk path unchanged). Levels use Rename Level…. */
  const renameAssetDisplayName = useCallback(async (assetId, name) => {
    const result = await renameAsset(assetId, name);
    setRegistry(normalizeRegistry(result.registry));
    setRevision((r) => r + 1);
    return result.asset;
  }, []);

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
  }, [getTextureUrl, notify, setStatus, selectAsset]);

  const duplicateMaterial = useCallback(async (id) => {
    const source = await (async () => {
      if (materialCacheRef.current[id]) return materialCacheRef.current[id];
      return normalizeMaterialDefinition(await fetchMaterialDefinition(id));
    })();
    const payload = materialDraftForDuplicate(source);
    if (!payload) throw new Error('Cannot duplicate material');
    setStatus(`Duplicating ${source.name}…`);
    return createNewMaterial(payload);
  }, [createNewMaterial, setStatus]);

  const lensflareCacheRef = useRef({});

  const getLensflareDefinition = useCallback(async (id) => {
    if (!id) return null;
    if (lensflareCacheRef.current[id]) return lensflareCacheRef.current[id];
    try {
      let def;
      try {
        def = normalizeLensflareDefinition(await fetchLensflareDefinition(id));
      } catch {
        const entry = findAsset(registry, id);
        if (!entry?.path) return null;
        const res = await fetch(`/assets/${entry.path}`);
        if (!res.ok) return null;
        def = normalizeLensflareDefinition(await res.json());
      }
      if (def) lensflareCacheRef.current[def.id] = def;
      return def;
    } catch {
      return null;
    }
  }, [registry]);

  const createNewLensflare = useCallback(async (partial = {}) => {
    setStatus('Creating lensflare…');
    const result = await createLensflare(partial);
    const def = normalizeLensflareDefinition(result.definition);
    if (def) lensflareCacheRef.current[def.id] = def;
    setRegistry(normalizeRegistry(result.registry));
    setRevision((r) => r + 1);
    selectAsset(result.asset.id);
    notify(`Created lensflare ${result.asset.name}`);
    return { asset: result.asset, definition: def };
  }, [notify, setStatus, selectAsset]);

  const duplicateLensflare = useCallback(async (id) => {
    const source = await (async () => {
      if (lensflareCacheRef.current[id]) return lensflareCacheRef.current[id];
      return normalizeLensflareDefinition(await fetchLensflareDefinition(id));
    })();
    const payload = lensflareDefinitionForDuplicate(source);
    setStatus(`Duplicating ${source.name}…`);
    return createNewLensflare(payload);
  }, [createNewLensflare, setStatus]);

  const saveLensflareDefinition = useCallback(async (id, partial) => {
    const result = await updateLensflare(id, partial);
    const def = normalizeLensflareDefinition(result.definition);
    if (def) lensflareCacheRef.current[def.id] = def;
    setRegistry(normalizeRegistry(result.registry));
    setRevision((r) => r + 1);
    notify(`Updated lensflare ${result.asset.name}`);
    return { asset: result.asset, definition: def };
  }, [notify]);

  // Skybox objects keep their full definition in registry meta, so reads are synchronous.
  const getSkyboxDefinition = useCallback(
    (id) => skyboxFromRegistryEntry(findAsset(registry, id)),
    [registry],
  );

  const createNewSkybox = useCallback(async (partial = {}) => {
    setStatus('Creating skybox…');
    const result = await createSkybox(partial);
    setRegistry(normalizeRegistry(result.registry));
    setRevision((r) => r + 1);
    selectAsset(result.asset.id);
    notify(`Created skybox ${result.asset.name}`);
    return { asset: result.asset, definition: result.definition };
  }, [notify, setStatus, selectAsset]);

  const duplicateSkybox = useCallback(async (id) => {
    const source = getSkyboxDefinition(id);
    if (!source) throw new Error('Skybox not found');
    setStatus(`Duplicating ${source.name}…`);
    return createNewSkybox(skyboxDefinitionForDuplicate(source));
  }, [createNewSkybox, getSkyboxDefinition, setStatus]);

  const saveSkyboxDefinition = useCallback(async (id, partial) => {
    const result = await updateSkybox(id, partial);
    setRegistry(normalizeRegistry(result.registry));
    setRevision((r) => r + 1);
    notify(`Updated skybox ${result.asset.name}`);
    return { asset: result.asset, definition: result.definition };
  }, [notify]);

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

  const controllerCacheRef = useRef({});

  const createNewController = useCallback(async (partial = {}) => {
    setStatus('Creating controller…');
    const result = await createController(partial);
    const def = normalizePlayControllerDefinition(result.definition);
    if (def) controllerCacheRef.current[def.id] = def;
    setRegistry(normalizeRegistry(result.registry));
    setRevision((r) => r + 1);
    selectAsset(result.asset.id);
    notify(`Created controller ${result.asset.name}`);
    return { asset: result.asset, definition: def };
  }, [notify, setStatus, selectAsset]);

  const duplicateController = useCallback(async (id) => {
    const source = await (async () => {
      if (controllerCacheRef.current[id]) return controllerCacheRef.current[id];
      return normalizePlayControllerDefinition(await fetchControllerDefinition(id));
    })();
    const payload = playControllerDefinitionForDuplicate(source);
    setStatus(`Duplicating ${source.name}…`);
    return createNewController(payload);
  }, [createNewController, setStatus]);

  const saveControllerDefinition = useCallback(async (id, partial) => {
    const result = await updateController(id, partial);
    const def = normalizePlayControllerDefinition(result.definition);
    if (def) controllerCacheRef.current[def.id] = def;
    setRegistry(normalizeRegistry(result.registry));
    setRevision((r) => r + 1);
    notify(`Updated controller ${result.asset.name}`);
    return { asset: result.asset, definition: def };
  }, [notify]);

  const getControllerDefinition = useCallback(async (id) => {
    if (!id) return null;
    if (controllerCacheRef.current[id]) return controllerCacheRef.current[id];
    try {
      const def = normalizePlayControllerDefinition(await fetchControllerDefinition(id));
      if (def) controllerCacheRef.current[id] = def;
      return def;
    } catch {
      return null;
    }
  }, []);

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
  }, [getTextureUrl, notify]);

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
  }, [registry]);

  const getPrefabDefinitionSync = useCallback((id) => {
    return prefabCacheRef.current[id] || prefabDefs[id] || null;
  }, [prefabDefs, revision]);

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
  }, [registry, notify, selectAsset]);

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
  }, [getPrefabDefinition, registry, notify, setStatus, selectAsset]);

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
    duplicateSkybox,
    duplicateController,
    duplicatePrefab,
    notify,
    setStatus,
  ]);

  const folders = useMemo(() => {
    const list = normalizeContentFolderList(registry?.folders, registry?.assets || []);
    return ensureDefaultContentCategory(list, registry?.folderMeta || {}).folders;
  }, [registry, revision]);

  const folderMeta = useMemo(() => {
    const list = normalizeContentFolderList(registry?.folders, registry?.assets || []);
    return ensureDefaultContentCategory(list, registry?.folderMeta || {}).folderMeta;
  }, [registry, revision]);

  const folderTree = useMemo(
    () => buildFolderTree(folders, folderMeta),
    [folders, folderMeta],
  );

  const applyFolderOpLocal = useCallback((op) => {
    const applied = applyFolderOp(registry, op);
    if (!applied.ok) throw new Error(applied.error || 'Folder operation failed');
    setRegistry(normalizeRegistryWithContentCategories(applied.registry));
    setRevision((r) => r + 1);
    return applied;
  }, [registry]);

  const mutateFolders = useCallback(async (op) => {
    try {
      const result = await runAssetFolderOp(op);
      setRegistry(normalizeRegistryWithContentCategories({
        ...registry,
        folders: result.folders,
        folderMeta: result.folderMeta ?? registry.folderMeta,
        assets: result.assets,
      }));
      setRevision((r) => r + 1);
      return result;
    } catch (err) {
      // Disk-backed folder create/rename/move/delete must hit the asset API.
      // Category chrome + reorder/icon-color may still apply in-memory on static preview.
      const diskOp = op?.type === 'create' || op?.type === 'rename'
        || op?.type === 'move' || op?.type === 'delete';
      const categoryOnly = op?.kind === 'category'
        || (op?.type === 'delete' && registry?.folderMeta?.[op?.path]?.kind === 'category');
      if (
        (!diskOp || categoryOnly)
        && /failed:\s*404|Failed to fetch|folder operation failed:\s*5/i.test(String(err.message || ''))
      ) {
        return applyFolderOpLocal(op);
      }
      throw err;
    }
  }, [registry, applyFolderOpLocal]);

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
  }, [registry]);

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
  }, [registry]);

  const assetResolver = useMemo(() => ({
    getSkyboxDefinition,
    getTextureUrl,
    getTextureAsset,
    getMeshUrl,
    getMeshBoundsMeters,
    getMeshBoundsCenterMeters,
    getMaterialDefinition,
    getPrefabDefinition,
    getPrefabDefinitionSync,
  }), [
    getSkyboxDefinition,
    getTextureUrl,
    getTextureAsset,
    getMeshUrl,
    getMeshBoundsMeters,
    getMeshBoundsCenterMeters,
    getMaterialDefinition,
    getPrefabDefinition,
    getPrefabDefinitionSync,
  ]);

  const value = useMemo(() => ({
    folders,
    folderMeta,
    folderTree,
    mutateFolders,
    materialLibrary,
    setMaterialLibraryLayout,
    textureLibrary,
    setTextureLibraryLayout,
    registry,
    revision,
    materialDefs,
    selectedAssetId,
    selectedAssetIds,
    selectedAsset,
    searchQuery,
    setSearchQuery,
    selectAsset,
    selectAssetInList,
    clearSelection,
    queryAssets,
    beginAssetDrag,
    dragMime: ASSET_DRAG_MIME,
    refreshRegistry,
    importTexture,
    replaceTexture,
    importMesh,
    importDerivedMeshGlb,
    updateMeshMeta,
    updateTextureMeta,
    renameAssetDisplayName,
    duplicateAssetById,
    getTextureAsset,
    createNewMaterial,
    duplicateMaterial,
    saveMaterialDefinition,
    getMaterialDefinition,
    createNewLensflare,
    duplicateLensflare,
    saveLensflareDefinition,
    getLensflareDefinition,
    createNewSkybox,
    duplicateSkybox,
    saveSkyboxDefinition,
    getSkyboxDefinition,
    createNewController,
    duplicateController,
    saveControllerDefinition,
    getControllerDefinition,
    getPrefabDefinition,
    getPrefabDefinitionSync,
    savePrefabDefinition,
    prefabDefs,
    assetResolver,
    status,
    setStatus,
    notify,
  }), [
    folders,
    folderMeta,
    folderTree,
    mutateFolders,
    materialLibrary,
    setMaterialLibraryLayout,
    textureLibrary,
    setTextureLibraryLayout,
    registry,
    revision,
    materialDefs,
    selectedAssetId,
    selectedAssetIds,
    selectedAsset,
    searchQuery,
    selectAsset,
    selectAssetInList,
    clearSelection,
    queryAssets,
    beginAssetDrag,
    refreshRegistry,
    importTexture,
    replaceTexture,
    importMesh,
    importDerivedMeshGlb,
    updateMeshMeta,
    updateTextureMeta,
    renameAssetDisplayName,
    duplicateAssetById,
    getTextureAsset,
    createNewMaterial,
    duplicateMaterial,
    saveMaterialDefinition,
    getMaterialDefinition,
    createNewLensflare,
    duplicateLensflare,
    saveLensflareDefinition,
    getLensflareDefinition,
    createNewSkybox,
    duplicateSkybox,
    saveSkyboxDefinition,
    getSkyboxDefinition,
    createNewController,
    duplicateController,
    saveControllerDefinition,
    getControllerDefinition,
    getPrefabDefinition,
    getPrefabDefinitionSync,
    savePrefabDefinition,
    prefabDefs,
    assetResolver,
    status,
    setStatus,
    notify,
  ]);

  return (
    <AssetBrowserContext.Provider value={value}>
      {children}
    </AssetBrowserContext.Provider>
  );
}

export function useAssetBrowser() {
  const ctx = useContext(AssetBrowserContext);
  if (!ctx) throw new Error('useAssetBrowser must be used within AssetBrowserProvider');
  return ctx;
}
