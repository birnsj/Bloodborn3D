// Pure helpers for the asset browser's registry state.
import { normalizeRegistry } from '../../../assets/AssetRegistry.js';
import {
  dropLegacyBareContentFolders,
  ensureDefaultContentCategory,
  normalizeContentFolderList,
} from '../../../assets/contentFolders.js';

/** Normalize a registry and make sure the default content category exists. */
export function normalizeRegistryWithContentCategories(raw) {
  const next = normalizeRegistry(raw);
  const folders = dropLegacyBareContentFolders(
    normalizeContentFolderList(next.folders, next.assets || []),
  );
  const ensured = ensureDefaultContentCategory(folders, next.folderMeta || {});
  return {
    ...next,
    folders: ensured.folders,
    folderMeta: ensured.folderMeta,
  };
}
