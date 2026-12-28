// Part of AssetBrowserProvider, grouped by concern. Called once from AssetBrowserContext.jsx.
import { useCallback, useMemo } from 'react';
import {
  applyFolderOp,
  buildFolderTree,
  dropLegacyBareContentFolders,
  ensureDefaultContentCategory,
  normalizeContentFolderList,
} from '../../../assets/contentFolders.js';
import { runAssetFolderOp } from '../../../io/assetFileApi.js';
import { normalizeRegistryWithContentCategories } from './registryHelpers.js';
import { invalidateMovedAssetCaches } from '../invalidateMovedAssetCaches.js';

export function useAssetFolders({
  registry,
  revision,
  setRegistry,
  setRevision,
}) {
  const folders = useMemo(() => {
    const list = dropLegacyBareContentFolders(
      normalizeContentFolderList(registry?.folders, registry?.assets || []),
    );
    return ensureDefaultContentCategory(list, registry?.folderMeta || {}).folders;
  }, [registry, revision]);

  const folderMeta = useMemo(() => {
    const list = dropLegacyBareContentFolders(
      normalizeContentFolderList(registry?.folders, registry?.assets || []),
    );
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
  }, [registry, setRevision, setRegistry]);

  const mutateFolders = useCallback(async (op) => {
    try {
      const result = await runAssetFolderOp(op);
      await invalidateMovedAssetCaches(registry.assets, result.assets);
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
  }, [registry, applyFolderOpLocal, setRegistry, setRevision]);

  return {
    folders,
    folderMeta,
    folderTree,
    mutateFolders,
  };
}
