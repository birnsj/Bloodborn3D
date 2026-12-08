/**
 * Where an AI Assets import or save lands in the Content Browser (or Project Art).
 * One package name keeps a mesh and its textures (and an optional material) together.
 */

export const AI_ASSETS_SEGMENT = 'AI Assets';

export function sanitizePackageName(name) {
  const cleaned = String(name || '')
    .replace(/[\\/:*?"<>|]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 64);
  return cleaned || 'Asset';
}

export function normalizeFolder(folder) {
  return String(folder || '')
    .replace(/\\/g, '/')
    .replace(/^\/+|\/+$/g, '')
    .replace(/\/+/g, '/');
}

export function joinFolder(...parts) {
  return normalizeFolder(parts.filter((part) => part != null && String(part).length).join('/'));
}

/** Path under `kindRoot`, or '' when `folder` is the root itself. */
export function kindRelative(folder, kindRoot) {
  const current = normalizeFolder(folder);
  const root = normalizeFolder(kindRoot);
  if (!root) return current;
  if (current === root) return '';
  if (current.startsWith(`${root}/`)) return current.slice(root.length + 1);
  return '';
}

export function aiAssetsQuickFolder(kindRoot) {
  return joinFolder(kindRoot, AI_ASSETS_SEGMENT);
}

/**
 * Folders the dialog can show: the kind root, the reserved AI Assets folder, and
 * any existing folders already under that root.
 */
export function foldersUnder(folders, kindRoot) {
  const root = normalizeFolder(kindRoot);
  const set = new Set();
  if (root) {
    set.add(root);
    set.add(aiAssetsQuickFolder(root));
  } else {
    set.add('');
    set.add(AI_ASSETS_SEGMENT);
  }
  for (const raw of folders || []) {
    const folder = normalizeFolder(raw);
    if (!root) {
      set.add(folder);
      continue;
    }
    if (folder === root || folder.startsWith(`${root}/`)) set.add(folder);
  }
  return [...set].sort((a, b) => a.localeCompare(b));
}

/**
 * `chosenFolder` is the parent the user picked.
 * When the result has companions (maps, a material), the primary file goes in
 * `chosenFolder/<package>` and companions mirror that relative path under their kind root.
 * A lone texture, video, or sound stays in the folder the user picked.
 */
export function packageDestinations({
  kindRoot,
  chosenFolder,
  packageName,
  companionKindRoot = 'Project Content/Textures',
  materialKindRoot = 'Project Content/Materials',
  hasCompanions = false,
} = {}) {
  const pkg = sanitizePackageName(packageName);
  const root = normalizeFolder(kindRoot);
  const chosen = normalizeFolder(chosenFolder) || root;
  const relative = kindRelative(chosen, root);
  const primaryFolder = hasCompanions ? joinFolder(chosen, pkg) : chosen;
  const textureFolder = joinFolder(companionKindRoot, relative, hasCompanions ? pkg : '');
  const materialFolder = joinFolder(materialKindRoot, relative, hasCompanions ? pkg : '');
  return {
    packageName: pkg,
    primaryFolder,
    textureFolder,
    materialFolder,
    usedAiAssetsFolder: relative === AI_ASSETS_SEGMENT || relative.startsWith(`${AI_ASSETS_SEGMENT}/`),
  };
}
