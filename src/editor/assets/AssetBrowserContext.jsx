import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { ASSET_DRAG_MIME, getCatalogAsset } from '../../assets/assetCatalog.js';
import { useEditorDialogs } from '../../ui/dialogs/EditorDialogContext.jsx';
import { reportEditorMessage } from '../../ui/dialogs/reportEditorMessage.js';
import { useEditorSettings } from '../EditorSettingsContext.jsx';
import { clearSharedDefinitionCaches, useRegistryRefresh } from './browser/useRegistryRefresh.js';
import { useAssetSelection } from './browser/useAssetSelection.js';
import { useAssetLookups } from './browser/useAssetLookups.js';
import { useMaterialAssets } from './browser/useMaterialAssets.js';
import { useAssetImports } from './browser/useAssetImports.js';
import { useDefinitionAssets } from './browser/useDefinitionAssets.js';
import { usePrefabAssets } from './browser/usePrefabAssets.js';
import { useAssetDuplicate } from './browser/useAssetDuplicate.js';
import { useAssetFolders } from './browser/useAssetFolders.js';
import { useAssetLibraries } from './browser/useAssetLibraries.js';
import { beginAssetDrag } from './browser/assetDrag.js';
import { publishAssetStatus } from './assetStatusBridge.js';
import { normalizeRegistryWithContentCategories } from './browser/registryHelpers.js';
import {
  adoptExternalAssetRename,
  allowExternalAssetMutation,
  assetIdsAffectedByFolderOp,
  cancelledAssetMutationError,
} from './assetExternalMutation.js';

const AssetBrowserContext = createContext(null);

/**
 * Shared Content Browser ↔ Asset Viewer state + project asset registry.
 * Independent of GameRuntime / level world, but provides resolvers for it.
 */
export function AssetBrowserProvider({ children }) {
  const dialogs = useEditorDialogs();
  const { settings } = useEditorSettings();
  const [registry, setRegistry] = useState(() => normalizeRegistryWithContentCategories({ assets: [] }));
  // The registry as last rendered. refreshRegistry notes it at the start, so it can tell whether
  // a save landed while it was reading (see the commit in refreshRegistry).
  const registryRef = useRef(registry);
  useEffect(() => {
    registryRef.current = registry;
  }, [registry]);
  const [materialDefs, setMaterialDefs] = useState({});
  const [prefabDefs, setPrefabDefs] = useState({});
  const [searchQuery, setSearchQuery] = useState('');
  const [status, setStatusState] = useState('');
  const [revision, setRevision] = useState(0);
  const materialCacheRef = useRef({});
  const prefabCacheRef = useRef({});

  const setStatus = useCallback((message) => {
    const next = String(message ?? '');
    setStatusState(next);
    publishAssetStatus(next);
  }, []);

  const notify = useCallback((message, options = {}) => {
    // Default: status bar + dialog only when the message is not a quiet routine update.
    // Pass `{ dialog: true }` to force, or `{ dialog: false }` for status-only.
    // Settings → Show notice dialogs off keeps auto notices on the status bar only.
    reportEditorMessage(setStatus, dialogs, message, {
      ...options,
      allowDialogs: settings.showNoticeDialogs !== false,
    });
  }, [dialogs, settings.showNoticeDialogs, setStatus]);

  const { refreshRegistry, assetsReady } = useRegistryRefresh({
    notify,
    registryRef,
    setRegistry,
    setRevision,
    setMaterialDefs,
    setPrefabDefs,
    materialCacheRef,
    prefabCacheRef,
  });

  // Primary selection = last selected id (Details / Materials / New Material).
  const {
    selectedAssetIds,
    selectedAssetId,
    selectAsset,
    selectAssetInList,
    clearSelection,
    retainSelection,
  } = useAssetSelection();

  const selectedAsset = useMemo(
    () => getCatalogAsset(registry, selectedAssetId, materialDefs, prefabDefs),
    [registry, selectedAssetId, materialDefs, prefabDefs, revision],
  );

  const {
    queryAssets,
    getTextureUrl,
    getAudioUrl,
    getTextureAsset,
    getMeshBoundsMeters,
    getMeshBoundsCenterMeters,
    getMeshUrl,
    getSkyboxDefinition,
  } = useAssetLookups({ registry, revision, searchQuery, materialDefs, prefabDefs });

  const {
    getMaterialDefinition,
    getEffectiveMaterialDefinition,
    createNewMaterial,
    createMaterialInstanceOf,
    duplicateMaterial,
    saveMaterialDefinition,
    forgetMaterialCache,
  } = useMaterialAssets({
    registry,
    materialCacheRef,
    setMaterialDefs,
    setRegistry,
    setRevision,
    setStatus,
    notify,
    selectAsset,
    getTextureUrl,
  });

  const {
    importTexture,
    replaceTexture,
    importMesh,
    importDerivedMeshGlb,
    updateMeshMeta,
    updateTextureMeta,
    renameAssetDisplayName,
  } = useAssetImports({
    materialCacheRef,
    setRegistry,
    setRevision,
    setStatus,
    notify,
    selectAsset,
  });

  const {
    createNewLensflare,
    duplicateLensflare,
    saveLensflareDefinition,
    getLensflareDefinition,
    createNewParticle,
    duplicateParticle,
    saveParticleDefinition,
    getParticleDefinition,
    createNewSkybox,
    duplicateSkybox,
    removeSkybox,
    saveSkyboxDefinition,
    createNewController,
    duplicateController,
    saveControllerDefinition,
    getControllerDefinition,
    forgetDefinitionCache,
    clearDefinitionCaches,
  } = useDefinitionAssets({
    registry,
    setRegistry,
    setRevision,
    setStatus,
    notify,
    selectAsset,
    getSkyboxDefinition,
  });

  const {
    getPrefabDefinition,
    getPrefabDefinitionSync,
    savePrefabDefinition,
    duplicatePrefab,
    forgetPrefabCache,
  } = usePrefabAssets({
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
  });

  const { duplicateAssetById } = useAssetDuplicate({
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
  });

  const {
    folders,
    folderMeta,
    folderTree,
    mutateFolders: mutateFoldersRaw,
  } = useAssetFolders({ registry, revision, setRegistry, setRevision });

  // Cached definitions carry the name, so a rename must drop them or the next Save restores it.
  const forgetAssetDefinitions = useCallback((assetId) => {
    forgetMaterialCache?.(assetId);
    forgetPrefabCache?.(assetId);
    forgetDefinitionCache?.(assetId);
  }, [forgetMaterialCache, forgetPrefabCache, forgetDefinitionCache]);

  const resetProjectAssetCaches = useCallback(() => {
    materialCacheRef.current = {};
    prefabCacheRef.current = {};
    setMaterialDefs({});
    setPrefabDefs({});
    clearDefinitionCaches?.();
    clearSharedDefinitionCaches();
  }, [clearDefinitionCaches, materialCacheRef, prefabCacheRef]);

  const renameAssetDisplayNameGuarded = useCallback(async (assetId, name) => {
    const allowed = await allowExternalAssetMutation([assetId]);
    if (!allowed) throw cancelledAssetMutationError('Rename');
    const asset = await renameAssetDisplayName(assetId, name);
    forgetAssetDefinitions(assetId);
    adoptExternalAssetRename(assetId, asset?.name || name);
    return asset;
  }, [renameAssetDisplayName, forgetAssetDefinitions]);

  const mutateFolders = useCallback(async (op) => {
    const ids = assetIdsAffectedByFolderOp(registry, op);
    if (ids.length) {
      const allowed = await allowExternalAssetMutation(ids);
      if (!allowed) throw cancelledAssetMutationError(op?.type === 'move-asset' ? 'Move' : 'Folder change');
    }
    return mutateFoldersRaw(op);
  }, [registry, mutateFoldersRaw]);

  const {
    materialLibrary,
    setMaterialLibraryLayout,
    textureLibrary,
    setTextureLibraryLayout,
  } = useAssetLibraries({ registry, setRegistry, setRevision });

  const assetResolver = useMemo(() => ({
    getSkyboxDefinition,
    getTextureUrl,
    getAudioUrl,
    getTextureAsset,
    getMeshUrl,
    getMeshBoundsMeters,
    getMeshBoundsCenterMeters,
    // The renderer always receives the effective definition (an instance flattened with its parent).
    getMaterialDefinition: getEffectiveMaterialDefinition,
    getLensflareDefinition,
    getParticleDefinition,
    getPrefabDefinition,
    getPrefabDefinitionSync,
  }), [
    getSkyboxDefinition,
    getTextureUrl,
    getAudioUrl,
    getTextureAsset,
    getMeshUrl,
    getMeshBoundsMeters,
    getMeshBoundsCenterMeters,
    getEffectiveMaterialDefinition,
    getLensflareDefinition,
    getParticleDefinition,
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
    assetsReady,
    materialDefs,
    selectedAssetId,
    selectedAssetIds,
    selectedAsset,
    searchQuery,
    setSearchQuery,
    selectAsset,
    selectAssetInList,
    clearSelection,
    retainSelection,
    queryAssets,
    beginAssetDrag,
    dragMime: ASSET_DRAG_MIME,
    refreshRegistry,
    forgetAssetDefinitions,
    resetProjectAssetCaches,
    importTexture,
    replaceTexture,
    importMesh,
    importDerivedMeshGlb,
    updateMeshMeta,
    updateTextureMeta,
    renameAssetDisplayName: renameAssetDisplayNameGuarded,
    duplicateAssetById,
    getTextureAsset,
    createNewMaterial,
    createMaterialInstanceOf,
    duplicateMaterial,
    saveMaterialDefinition,
    getMaterialDefinition,
    getEffectiveMaterialDefinition,
    createNewLensflare,
    duplicateLensflare,
    saveLensflareDefinition,
    getLensflareDefinition,
    createNewParticle,
    duplicateParticle,
    saveParticleDefinition,
    getParticleDefinition,
    createNewSkybox,
    duplicateSkybox,
    removeSkybox,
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
    assetsReady,
    materialDefs,
    selectedAssetId,
    selectedAssetIds,
    selectedAsset,
    searchQuery,
    selectAsset,
    selectAssetInList,
    clearSelection,
    retainSelection,
    queryAssets,
    refreshRegistry,
    forgetAssetDefinitions,
    resetProjectAssetCaches,
    importTexture,
    replaceTexture,
    importMesh,
    importDerivedMeshGlb,
    updateMeshMeta,
    updateTextureMeta,
    renameAssetDisplayNameGuarded,
    duplicateAssetById,
    getTextureAsset,
    createNewMaterial,
    createMaterialInstanceOf,
    duplicateMaterial,
    saveMaterialDefinition,
    getMaterialDefinition,
    getEffectiveMaterialDefinition,
    createNewLensflare,
    duplicateLensflare,
    saveLensflareDefinition,
    getLensflareDefinition,
    createNewParticle,
    duplicateParticle,
    saveParticleDefinition,
    getParticleDefinition,
    createNewSkybox,
    duplicateSkybox,
    removeSkybox,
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
