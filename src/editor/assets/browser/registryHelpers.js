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

function stableRegistryFingerprint(registry) {
  const reg = normalizeRegistryWithContentCategories(registry);
  const assets = [...(reg.assets || [])]
    .map((asset) => ({
      id: asset.id,
      kind: asset.kind,
      name: asset.name,
      folder: asset.folder,
      path: asset.path,
      originalName: asset.originalName,
      tags: asset.tags || [],
      meta: asset.meta || {},
      updatedAt: Number(asset.updatedAt) || 0,
    }))
    .sort((a, b) => String(a.id).localeCompare(String(b.id)));
  return JSON.stringify({
    folders: reg.folders || [],
    folderMeta: reg.folderMeta || {},
    materialLibrary: reg.materialLibrary || null,
    textureLibrary: reg.textureLibrary || null,
    assets,
  });
}

/**
 * Built-in controllers are injected during normalize with Date.now() when the disk
 * registry omitted them. Keep the stamps the editor already holds so a focus refresh
 * does not look like a content change.
 */
function withStableBuiltinControllerStamps(prev, next) {
  const prevById = new Map((prev?.assets || []).map((asset) => [asset.id, asset]));
  return {
    ...next,
    assets: (next?.assets || []).map((asset) => {
      const before = prevById.get(asset.id);
      if (!before || asset.kind !== 'controller' || asset.meta?.builtin !== true) return asset;
      return { ...asset, createdAt: before.createdAt, updatedAt: before.updatedAt };
    }),
  };
}

/**
 * True when a focus/visibility refresh read the same registry the editor already holds.
 * createdAt is ignored: normalize invents it when a disk entry omits the field.
 */
export function registryRefreshUnchanged(prev, next) {
  if (!prev || !next) return false;
  try {
    const normalizedNext = withStableBuiltinControllerStamps(
      prev,
      normalizeRegistryWithContentCategories(next),
    );
    return stableRegistryFingerprint(prev) === stableRegistryFingerprint(normalizedNext);
  } catch {
    return false;
  }
}
