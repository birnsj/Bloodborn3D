/**
 * Project Content vs Engine Content roots for the Content Browser / disk layout.
 * Engine = tool defaults (controllers, skyboxes, tutorials, verify fixtures).
 * Project = game / working content (everything else, per designer).
 */

export const PROJECT_CONTENT_ROOT = 'Project Content';
export const ENGINE_CONTENT_ROOT = 'Engine Content';

export const CONTENT_SCOPE_PROJECT = 'project';
export const CONTENT_SCOPE_ENGINE = 'engine';

function toPosix(p) {
  return String(p || '').replace(/\\/g, '/').replace(/^\/+|\/+$/g, '');
}

function basenamePosix(p) {
  const s = toPosix(p);
  const i = s.lastIndexOf('/');
  return i < 0 ? s : s.slice(i + 1);
}

function haystack(asset) {
  const tags = Array.isArray(asset?.tags) ? asset.tags.map(String) : [];
  return [
    asset?.id,
    asset?.name,
    asset?.path,
    asset?.folder,
    asset?.originalName,
    ...tags,
  ].map((x) => String(x || '').toLowerCase()).join('\n');
}

/**
 * Classify a registry asset into engine vs project.
 * Designer: all previously-ambiguous items are project.
 */
export function classifyContentScope(asset) {
  const folder = toPosix(asset?.folder);
  const path = toPosix(asset?.path);
  const kind = String(asset?.kind || '');
  const name = String(asset?.name || '');
  const hay = haystack(asset);

  if (folder === ENGINE_CONTENT_ROOT || folder.startsWith(`${ENGINE_CONTENT_ROOT}/`)) {
    return CONTENT_SCOPE_ENGINE;
  }
  if (folder === PROJECT_CONTENT_ROOT || folder.startsWith(`${PROJECT_CONTENT_ROOT}/`)) {
    return CONTENT_SCOPE_PROJECT;
  }

  // Starburst Flare Copy → project (before generic flare rules).
  if (/starburst/.test(hay) && /copy/.test(hay)) return CONTENT_SCOPE_PROJECT;

  // acceptance-gothic-mansion → project (designer: all ambiguous → project).
  if (/gothic-mansion|gothic.mansion/.test(hay)) return CONTENT_SCOPE_PROJECT;

  if (kind === 'controller' || folder === 'Controllers' || folder.startsWith('Controllers/')) {
    return CONTENT_SCOPE_ENGINE;
  }
  if (kind === 'skybox' || folder === 'Skyboxes' || folder.startsWith('Skyboxes/')) {
    return CONTENT_SCOPE_ENGINE;
  }
  if (kind === 'lensflare' || folder === 'Lensflares' || folder.startsWith('Lensflares/')) {
    return CONTENT_SCOPE_ENGINE;
  }

  // Library flare textures (not user copies).
  if (kind === 'texture' && (/tex_flare_/.test(hay) || /\/flare_/.test(path.toLowerCase()))) {
    return CONTENT_SCOPE_ENGINE;
  }

  if (folder === 'Levels/tutorials' || folder.startsWith('Levels/tutorials/')) {
    return CONTENT_SCOPE_ENGINE;
  }
  if (path.toLowerCase().includes('levels/tutorials/')) return CONTENT_SCOPE_ENGINE;

  if (kind === 'level') {
    const base = basenamePosix(path || name).replace(/\.json$/i, '');
    if (/^acceptance-/i.test(base) || /\/acceptance-/i.test(path) || /^open-sky-acceptance$/i.test(base)) {
      return CONTENT_SCOPE_ENGINE;
    }
    if (/^verify-/i.test(base) || /\/verify-/i.test(path)) return CONTENT_SCOPE_ENGINE;
    return CONTENT_SCOPE_PROJECT;
  }

  if (/\bverify\b/.test(hay) || (Array.isArray(asset?.tags) && asset.tags.map(String).includes('verify'))) {
    return CONTENT_SCOPE_ENGINE;
  }
  if (/batch\d|fixture|matcap|ktx2|uv.?fixture|\btoon\b/.test(hay)) {
    return CONTENT_SCOPE_ENGINE;
  }

  return CONTENT_SCOPE_PROJECT;
}

export function contentRootForScope(scope) {
  return scope === CONTENT_SCOPE_ENGINE ? ENGINE_CONTENT_ROOT : PROJECT_CONTENT_ROOT;
}

/**
 * Strip an existing Project/Engine content root prefix so remapping is idempotent.
 */
export function stripContentRoot(folderOrPath) {
  const p = toPosix(folderOrPath);
  for (const root of [PROJECT_CONTENT_ROOT, ENGINE_CONTENT_ROOT]) {
    if (p === root) return '';
    if (p.startsWith(`${root}/`)) return p.slice(root.length + 1);
  }
  return p;
}

/**
 * Map an old browser folder into Project Content/… or Engine Content/….
 */
export function remapContentFolder(oldFolder, scope) {
  const root = contentRootForScope(scope);
  const rest = stripContentRoot(oldFolder);
  if (!rest) return root;
  return `${root}/${rest}`;
}

/**
 * New on-disk path for an asset after remapping its folder.
 * Flat kind-bucket files (`textures/x.png`) move to `<newFolder>/x.png`.
 */
export function remapContentAssetPath(oldPath, oldFolder, newFolder) {
  const path = toPosix(oldPath);
  if (!path || path.startsWith('previews/')) return path;
  const from = toPosix(oldFolder);
  const to = toPosix(newFolder);
  if (!to) return path;

  const base = basenamePosix(path);
  if (!from) return `${to}/${base}`;

  // Path already under old folder (any casing on first segment).
  const pathLower = path.toLowerCase();
  const fromLower = from.toLowerCase();
  if (pathLower === fromLower || pathLower.startsWith(`${fromLower}/`)) {
    const rest = path.slice(from.length).replace(/^\//, '');
    return rest ? `${to}/${rest}` : `${to}/${base}`;
  }

  // Flat kind bucket: textures/file.png while folder is Textures or Textures/Walls
  const parts = path.split('/');
  if (parts.length === 2) {
    return `${to}/${parts[1]}`;
  }

  // Nested under a kind root with different casing
  const first = parts[0];
  const fromFirst = from.split('/')[0];
  if (first && fromFirst && first.toLowerCase() === fromFirst.toLowerCase()) {
    const rest = parts.slice(1).join('/');
    const fromRest = from.split('/').slice(1).join('/');
    if (!fromRest) return `${to}/${rest}`;
    if (rest.toLowerCase().startsWith(fromRest.toLowerCase())) {
      const tail = rest.slice(fromRest.length).replace(/^\//, '');
      return tail ? `${to}/${tail}` : `${to}/${base}`;
    }
  }

  return `${to}/${base}`;
}

/** Kind-bucket segment under a content root (Meshes, Controllers, …). */
export function kindBucketUnderContentRoot(kindBucket, scope = CONTENT_SCOPE_PROJECT) {
  const bucket = toPosix(kindBucket);
  if (!bucket) return contentRootForScope(scope);
  return `${contentRootForScope(scope)}/${bucket}`;
}

export function isUnderEngineContent(folderOrPath) {
  const p = toPosix(folderOrPath);
  return p === ENGINE_CONTENT_ROOT || p.startsWith(`${ENGINE_CONTENT_ROOT}/`);
}

export function isUnderProjectContent(folderOrPath) {
  const p = toPosix(folderOrPath);
  return p === PROJECT_CONTENT_ROOT || p.startsWith(`${PROJECT_CONTENT_ROOT}/`);
}
