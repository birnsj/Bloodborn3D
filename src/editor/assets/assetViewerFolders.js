import {
  countAssetsInFolder,
  folderNameOf,
  folderParentOf,
  isContentCategory,
  normalizeFolderPath,
} from '../../assets/contentFolders.js';

/**
 * Sub-folders the Asset Viewer shows (as tiles) for the open Content Browser folder.
 * Direct children only, in the registry folder order, so a rearranged tree reads the same here.
 * Category headers are list-order sections rather than path parents, so they never appear here.
 *
 * @param {string[]} folders registry folder paths
 * @param {string} parentPath the open folder
 * @param {object | null | undefined} folderMeta
 * @param {Array<{ folder?: string }>} assets registry assets (for the item count)
 * @param {string} [query] the Asset Viewer search text; filters by folder name
 * @returns {Array<{ path: string, name: string, count: number }>}
 */
export function listChildFolders(folders, parentPath, folderMeta, assets, query = '') {
  const parent = normalizeFolderPath(parentPath);
  if (!parent || isContentCategory(parent, folderMeta)) return [];
  const needle = String(query || '').trim().toLowerCase();
  const seen = new Set();
  const out = [];
  for (const raw of folders || []) {
    const path = normalizeFolderPath(raw);
    if (!path || seen.has(path)) continue;
    seen.add(path);
    if (folderParentOf(path) !== parent) continue;
    if (isContentCategory(path, folderMeta)) continue;
    const name = folderNameOf(path);
    if (needle && !name.toLowerCase().includes(needle)) continue;
    out.push({ path, name, count: countAssetsInFolder(assets, path, { recursive: true }) });
  }
  return out;
}
