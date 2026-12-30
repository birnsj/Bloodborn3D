/**
 * Destination folder for a new prefab instance.
 * Engine Content parents default to Project Content/Prefabs so game instances
 * stay with project content. Project Content parents keep their own folder.
 * An explicit folder is kept, including Engine Content.
 */

import { folderForKind } from './AssetRegistry.js';
import { isEngineContentFolder, normalizeFolderPath } from './contentFolders.js';

export function prefabInstanceFolder({ parentFolder = '', folder = '' } = {}) {
  const explicit = normalizeFolderPath(folder);
  if (explicit) return explicit;
  const parent = normalizeFolderPath(parentFolder);
  if (parent && !isEngineContentFolder(parent)) return parent;
  return folderForKind('prefab');
}
