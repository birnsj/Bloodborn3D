/**
 * Where a Project Art import lands and which tags it gets automatically.
 * TEMPORARY rebuild: rules as specified in the design notes (current folder,
 * else Imports; tags from folder + file name).
 */

export const IMPORTS_FOLDER = 'Imports';

const STOP_WORDS = new Set(['img', 'image', 'copy', 'screenshot', 'final', 'new', 'the', 'and', 'of']);
const MAX_FILE_TAGS = 8;

/** Folder the import goes into: the folder being viewed, otherwise Imports. */
export function resolveImportFolder({ viewMode, currentFolder }) {
  if (viewMode === 'folder' && currentFolder) return currentFolder;
  return IMPORTS_FOLDER;
}

/** Words from a file name: split on separators and camelCase, drop noise. */
export function tagsFromFileName(fileName) {
  const base = String(fileName || '').replace(/\.[^.]+$/, '');
  const words = base
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .split(/[^A-Za-z]+/)
    .map((w) => w.toLowerCase())
    .filter((w) => w.length >= 3 && !STOP_WORDS.has(w));
  return [...new Set(words)].slice(0, MAX_FILE_TAGS);
}

/** Tags from the destination folder path plus the file name. */
export function autoTagsForImport({ folder, fileName }) {
  const folderTags = String(folder || '')
    .split(/[\\/]+/)
    .map((s) => s.trim().toLowerCase())
    .filter((s) => s && s !== IMPORTS_FOLDER.toLowerCase());
  return [...new Set([...folderTags, ...tagsFromFileName(fileName)])];
}
