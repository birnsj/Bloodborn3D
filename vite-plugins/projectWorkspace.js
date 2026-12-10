/**
 * Active game-project roots for the editor (dev server).
 * Default = BloodBound tree under public/assets + repo project-art/.
 * Created projects live under a chosen parent folder (default projects/<slug>/).
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  ENGINE_CONTENT_ROOT,
  PROJECT_CONTENT_ROOT,
  isUnderEngineContent,
} from '../src/assets/projectEngineContent.js';
import { DEFAULT_GAME_SETTINGS, GAME_SETTINGS_REL } from '../src/core/gameSettings.js';
import { createEmptyLibrary } from '../src/editor/projectArt/schema.js';
import { atomicWriteJson } from './fsSafety.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const TOOL_ROOT = path.resolve(__dirname, '..');

export const DEFAULT_PROJECT_ID = 'bloodbound';
export const DEFAULT_PROJECT_NAME = 'BloodBound';
export const DEFAULT_ASSETS_DIR = path.join(TOOL_ROOT, 'public', 'assets');
export const DEFAULT_PROJECT_ART_DIR = path.join(TOOL_ROOT, 'project-art');
export const ENGINE_KIT_DIR = path.join(DEFAULT_ASSETS_DIR, ENGINE_CONTENT_ROOT);
export const PROJECTS_DIR = path.join(TOOL_ROOT, 'projects');
export const ACTIVE_PROJECT_FILE = path.join(TOOL_ROOT, '.editor-local', 'active-project.json');
export const KNOWN_PROJECTS_FILE = path.join(TOOL_ROOT, '.editor-local', 'known-projects.json');

/** Test overrides — never point these at production without cleanup. */
let projectsDirOverride = null;
let activeFileOverride = null;
let knownProjectsFileOverride = null;

export function getProjectsDir() {
  return projectsDirOverride || PROJECTS_DIR;
}

export function getActiveProjectFile() {
  return activeFileOverride || ACTIVE_PROJECT_FILE;
}

export function getKnownProjectsFile() {
  if (knownProjectsFileOverride) return knownProjectsFileOverride;
  if (activeFileOverride) {
    return path.join(path.dirname(activeFileOverride), 'known-projects.json');
  }
  return KNOWN_PROJECTS_FILE;
}

export const PROJECT_JSON_SCHEMA = 1;

/** Empty Project Content kind folders seeded into a new project. */
export const PROJECT_CONTENT_SEED_FOLDERS = Object.freeze([
  'Project Content/Textures',
  'Project Content/Meshes',
  'Project Content/Materials',
  'Project Content/Prefabs',
  'Project Content/Levels',
  'Project Content/Sounds',
  'Project Content/Videos',
  'Project Content/Timelines',
  'Project Content/Characters',
  'Project Content/Environments',
  'Project Content/AI Assets',
  'Project Content/Misc',
]);

let active = defaultActiveDescriptor();

function defaultActiveDescriptor() {
  return {
    id: DEFAULT_PROJECT_ID,
    name: DEFAULT_PROJECT_NAME,
    slug: DEFAULT_PROJECT_ID,
    isDefault: true,
    assetsDir: DEFAULT_ASSETS_DIR,
    projectArtDir: DEFAULT_PROJECT_ART_DIR,
    projectDir: null,
  };
}

export function getActiveProject() {
  return { ...active };
}

export function getAssetsDir() {
  return active.assetsDir;
}

export function getProjectArtDir() {
  return active.projectArtDir;
}

export function getRegistryPath() {
  return path.join(active.assetsDir, 'registry.json');
}

export function getEngineSkyboxesDir() {
  return path.join(active.assetsDir, ENGINE_CONTENT_ROOT, 'Skyboxes');
}

/** Default parent folder shown in Create Project (repo projects/). */
export function getDefaultProjectParentDir() {
  return getProjectsDir();
}

/** Slug for Create Project: lowercase, hyphenated, safe. */
export function slugifyProjectName(name) {
  const raw = String(name || '').trim().toLowerCase();
  const slug = raw
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
  return slug;
}

function isInside(root, candidate) {
  const r = path.resolve(root);
  const c = path.resolve(candidate);
  return c === r || c.startsWith(r + path.sep);
}

/**
 * Parent folder where a new project directory may be created.
 * Any existing local directory except the shipped BloodBound assets tree / tool public/.
 */
export function isAllowedProjectParentDir(absPath) {
  const abs = path.resolve(absPath);
  if (isInside(DEFAULT_ASSETS_DIR, abs)) return false;
  if (isInside(path.join(TOOL_ROOT, 'public'), abs)) return false;
  if (isInside(path.join(TOOL_ROOT, 'node_modules'), abs)) return false;
  if (isInside(path.join(TOOL_ROOT, 'src'), abs)) return false;
  if (isInside(path.join(TOOL_ROOT, 'dist'), abs)) return false;
  return true;
}

/** True when assetsDir is the default or a project .../assets folder. */
export function isAllowedActiveAssetsDir(absPath) {
  const abs = path.resolve(absPath);
  if (abs === path.resolve(DEFAULT_ASSETS_DIR)) return true;
  return path.basename(abs) === 'assets';
}

export function isAllowedProjectArtDir(absPath, projectDir = null) {
  const abs = path.resolve(absPath);
  if (abs === path.resolve(DEFAULT_PROJECT_ART_DIR)) return true;
  if (path.basename(abs) !== 'project-art') return false;
  if (projectDir) return path.resolve(path.dirname(abs)) === path.resolve(projectDir);
  return true;
}

/**
 * Validate a parent path for Create Project (exists, directory, not BloodBound assets).
 * @returns {Promise<string>} resolved absolute parent
 */
export async function resolveProjectParentDir(parentDir) {
  const raw = String(parentDir || '').trim() || getProjectsDir();
  const abs = path.resolve(raw);
  if (!isAllowedProjectParentDir(abs)) {
    const err = new Error('That folder cannot hold a project (reserved tool path)');
    err.code = 'INVALID_PARENT';
    throw err;
  }
  let st;
  try {
    st = await fs.stat(abs);
  } catch {
    const err = new Error(`Folder not found: ${abs}`);
    err.code = 'PARENT_NOT_FOUND';
    throw err;
  }
  if (!st.isDirectory()) {
    const err = new Error('Parent path must be a folder');
    err.code = 'INVALID_PARENT';
    throw err;
  }
  return abs;
}

/**
 * Test-only: redirect projects/ + active-project.json, and reset to BloodBound default.
 * @param {{ projectsDir?: string|null, activeFile?: string|null, knownFile?: string|null }} [opts]
 */
export function __testSetProjectsWorkspace({
  projectsDir = null,
  activeFile = null,
  knownFile = null,
} = {}) {
  projectsDirOverride = projectsDir ? path.resolve(projectsDir) : null;
  activeFileOverride = activeFile ? path.resolve(activeFile) : null;
  knownProjectsFileOverride = knownFile ? path.resolve(knownFile) : null;
  active = defaultActiveDescriptor();
  applyRoots();
}

export function __testResetProjectsWorkspace() {
  projectsDirOverride = null;
  activeFileOverride = null;
  knownProjectsFileOverride = null;
  active = defaultActiveDescriptor();
  applyRoots();
}

/**
 * Apply active roots into the asset / level / project-art / sky APIs.
 * Passed as a late-bound applicator to avoid circular imports at module load.
 */
let applyRootsHook = null;

export function registerProjectRootsApplicator(fn) {
  applyRootsHook = typeof fn === 'function' ? fn : null;
}

function applyRoots() {
  applyRootsHook?.(active);
}

async function readActiveFile() {
  try {
    const raw = await fs.readFile(getActiveProjectFile(), 'utf8');
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

async function writeActiveFile(descriptor) {
  const file = getActiveProjectFile();
  await fs.mkdir(path.dirname(file), { recursive: true });
  const payload = {
    schemaVersion: PROJECT_JSON_SCHEMA,
    id: descriptor.id,
    name: descriptor.name,
    slug: descriptor.slug,
    isDefault: Boolean(descriptor.isDefault),
  };
  if (descriptor.isDefault || !descriptor.projectDir) {
    payload.assetsRel = path.relative(TOOL_ROOT, descriptor.assetsDir).replace(/\\/g, '/');
    payload.projectArtRel = path.relative(TOOL_ROOT, descriptor.projectArtDir).replace(/\\/g, '/');
  } else {
    // Absolute project root — Create Project may place trees outside the tool repo.
    payload.projectDir = path.resolve(descriptor.projectDir);
  }
  await atomicWriteJson(file, payload);
}

function descriptorFromProjectDir(projectDir, meta = {}) {
  const abs = path.resolve(projectDir);
  const slug = slugifyProjectName(meta.slug || meta.id || path.basename(abs));
  if (!slug || slug === DEFAULT_PROJECT_ID) return null;
  const assetsDir = path.join(abs, 'assets');
  const projectArtDir = path.join(abs, 'project-art');
  return {
    id: slug,
    name: String(meta.name || slug),
    slug,
    isDefault: false,
    assetsDir,
    projectArtDir,
    projectDir: abs,
  };
}

function descriptorFromDisk(parsed) {
  if (!parsed || parsed.isDefault || parsed.id === DEFAULT_PROJECT_ID) {
    return defaultActiveDescriptor();
  }
  if (parsed.projectDir) {
    const next = descriptorFromProjectDir(parsed.projectDir, parsed);
    return next || defaultActiveDescriptor();
  }
  const slug = slugifyProjectName(parsed.slug || parsed.id || '');
  if (!slug || slug === DEFAULT_PROJECT_ID) return defaultActiveDescriptor();
  // Legacy / tool-relative form.
  if (parsed.assetsRel) {
    const assetsDir = path.resolve(TOOL_ROOT, parsed.assetsRel);
    const projectDir = path.dirname(assetsDir);
    const projectArtDir = parsed.projectArtRel
      ? path.resolve(TOOL_ROOT, parsed.projectArtRel)
      : path.join(projectDir, 'project-art');
    return {
      id: slug,
      name: String(parsed.name || slug),
      slug,
      isDefault: false,
      assetsDir,
      projectArtDir,
      projectDir,
    };
  }
  return descriptorFromProjectDir(path.join(getProjectsDir(), slug), parsed)
    || defaultActiveDescriptor();
}

async function readKnownProjects() {
  try {
    const raw = JSON.parse(await fs.readFile(getKnownProjectsFile(), 'utf8'));
    const list = Array.isArray(raw?.projects) ? raw.projects : [];
    return list
      .map((p) => ({
        id: slugifyProjectName(p?.id || p?.slug || ''),
        name: String(p?.name || p?.slug || ''),
        slug: slugifyProjectName(p?.slug || p?.id || ''),
        projectDir: p?.projectDir ? path.resolve(String(p.projectDir)) : null,
        createdAt: p?.createdAt || null,
      }))
      .filter((p) => p.slug && p.projectDir && p.slug !== DEFAULT_PROJECT_ID);
  } catch {
    return [];
  }
}

async function rememberKnownProject(descriptor) {
  if (!descriptor?.projectDir || descriptor.isDefault) return;
  const file = getKnownProjectsFile();
  const existing = await readKnownProjects();
  const abs = path.resolve(descriptor.projectDir);
  const previous = existing.find((p) => path.resolve(p.projectDir) === abs);
  const next = existing.filter((p) => path.resolve(p.projectDir) !== abs);
  next.push({
    id: descriptor.slug,
    name: descriptor.name,
    slug: descriptor.slug,
    projectDir: abs,
    // Opening a project again must not look like creating it again.
    createdAt: previous?.createdAt || Date.now(),
  });
  await fs.mkdir(path.dirname(file), { recursive: true });
  await atomicWriteJson(file, { schemaVersion: 1, projects: next });
}

/** Load persisted active project (call once on server start). */
export async function loadActiveProjectFromDisk() {
  const parsed = await readActiveFile();
  active = descriptorFromDisk(parsed);
  if (!active.isDefault) {
    try {
      await fs.access(path.join(active.projectDir, 'project.json'));
      await fs.access(active.assetsDir);
    } catch {
      active = defaultActiveDescriptor();
    }
  }
  applyRoots();
  return getActiveProject();
}

export async function setActiveDefaultProject() {
  active = defaultActiveDescriptor();
  await writeActiveFile(active);
  applyRoots();
  return getActiveProject();
}

async function activateProjectDir(projectDir) {
  const abs = path.resolve(projectDir);
  let meta;
  try {
    meta = JSON.parse(await fs.readFile(path.join(abs, 'project.json'), 'utf8'));
  } catch {
    const err = new Error(`Project not found at ${abs}`);
    err.code = 'PROJECT_NOT_FOUND';
    throw err;
  }
  const next = descriptorFromProjectDir(abs, meta);
  if (!next) {
    const err = new Error('Invalid project');
    err.code = 'INVALID_PROJECT';
    throw err;
  }
  try {
    await fs.access(next.assetsDir);
  } catch {
    const err = new Error('Project assets folder is missing');
    err.code = 'INVALID_PROJECT';
    throw err;
  }
  active = next;
  await writeActiveFile(active);
  await rememberKnownProject(active);
  applyRoots();
  return getActiveProject();
}

/** Open by slug: prefer known index, then projects/<slug>. */
export async function setActiveProjectBySlug(slug) {
  const clean = slugifyProjectName(slug);
  if (!clean || clean === DEFAULT_PROJECT_ID) {
    return setActiveDefaultProject();
  }
  const known = await readKnownProjects();
  const match = known.find((p) => p.slug === clean);
  if (match?.projectDir) {
    return activateProjectDir(match.projectDir);
  }
  return activateProjectDir(path.join(getProjectsDir(), clean));
}

export async function setActiveProjectByDir(projectDir) {
  const abs = path.resolve(String(projectDir || ''));
  if (!abs) {
    const err = new Error('Invalid project folder');
    err.code = 'INVALID_PROJECT';
    throw err;
  }
  return openProjectFromChosenPath(abs);
}

/** Case-insensitive path equality (Windows Explorer returns mixed casing). */
function sameFsPath(a, b) {
  const left = path.resolve(String(a || ''));
  const right = path.resolve(String(b || ''));
  if (process.platform === 'win32') {
    return left.toLowerCase() === right.toLowerCase();
  }
  return left === right;
}

/**
 * Open from a Windows Explorer folder choice: the BloodBound tool/repo folder,
 * public/ or public/assets, a project root with project.json, or that project's
 * assets/ child.
 * @param {string} chosenPath
 */
export async function openProjectFromChosenPath(chosenPath) {
  const abs = path.resolve(String(chosenPath || ''));
  if (!abs) {
    const err = new Error('Invalid project folder');
    err.code = 'INVALID_PROJECT';
    throw err;
  }

  const toolRoot = path.resolve(TOOL_ROOT);
  const publicDir = path.resolve(path.join(TOOL_ROOT, 'public'));
  const defaultAssets = path.resolve(DEFAULT_ASSETS_DIR);

  // Picking the tool folder (or public / public/assets) opens BloodBound.
  if (sameFsPath(abs, toolRoot) || sameFsPath(abs, publicDir) || sameFsPath(abs, defaultAssets)) {
    return setActiveDefaultProject();
  }

  if (path.basename(abs).toLowerCase() === 'assets') {
    const parent = path.dirname(abs);
    if (await pathExists(path.join(parent, 'project.json'))) {
      return activateProjectDir(parent);
    }
  }

  if (await pathExists(path.join(abs, 'project.json'))) {
    return activateProjectDir(abs);
  }

  const err = new Error(
    'Not a project folder (needs project.json next to assets/). '
    + `For ${DEFAULT_PROJECT_NAME}, choose the ${path.basename(toolRoot)} folder or public/assets.`,
  );
  err.code = 'PROJECT_NOT_FOUND';
  throw err;
}

export async function listProjects() {
  const byDir = new Map();
  const push = (entry) => {
    if (!entry?.projectDir && !entry?.isDefault) return;
    const key = entry.isDefault ? '__default__' : path.resolve(entry.projectDir);
    if (byDir.has(key) && !entry.active) return;
    byDir.set(key, entry);
  };

  push({
    id: DEFAULT_PROJECT_ID,
    name: DEFAULT_PROJECT_NAME,
    slug: DEFAULT_PROJECT_ID,
    isDefault: true,
    projectDir: null,
    active: active.isDefault,
  });

  try {
    const names = await fs.readdir(getProjectsDir());
    for (const name of names) {
      if (!name || name.startsWith('.')) continue;
      const projectDir = path.join(getProjectsDir(), name);
      try {
        const meta = JSON.parse(await fs.readFile(path.join(projectDir, 'project.json'), 'utf8'));
        const slug = slugifyProjectName(meta.slug || name);
        push({
          id: slug,
          name: String(meta.name || slug),
          slug,
          isDefault: false,
          projectDir,
          active: !active.isDefault && path.resolve(active.projectDir) === path.resolve(projectDir),
          createdAt: meta.createdAt || null,
        });
      } catch {
        /* skip incomplete folders */
      }
    }
  } catch {
    /* no projects dir yet */
  }

  for (const known of await readKnownProjects()) {
    try {
      await fs.access(path.join(known.projectDir, 'project.json'));
    } catch {
      continue;
    }
    push({
      id: known.slug,
      name: known.name || known.slug,
      slug: known.slug,
      isDefault: false,
      projectDir: known.projectDir,
      active: !active.isDefault && path.resolve(active.projectDir) === path.resolve(known.projectDir),
      createdAt: known.createdAt || null,
    });
  }

  return [...byDir.values()];
}

async function pathExists(p) {
  try {
    await fs.access(p);
    return true;
  } catch {
    return false;
  }
}

async function copyDir(src, dest) {
  await fs.cp(src, dest, { recursive: true, force: false, errorOnExist: false });
}

/**
 * Create a new project: Engine Content kit + empty Project Content + engine-only registry.
 * @param {{ name: string, parentDir?: string }} opts parentDir = folder that will contain `<slug>/`
 */
export async function createProject({ name, parentDir } = {}) {
  const displayName = String(name || '').trim();
  if (!displayName) {
    const err = new Error('Project name is required');
    err.code = 'NAME_REQUIRED';
    throw err;
  }
  const slug = slugifyProjectName(displayName);
  if (!slug) {
    const err = new Error('Project name must include letters or numbers');
    err.code = 'INVALID_NAME';
    throw err;
  }
  if (slug === DEFAULT_PROJECT_ID) {
    const err = new Error(`“${DEFAULT_PROJECT_NAME}” is reserved for the default project`);
    err.code = 'NAME_RESERVED';
    throw err;
  }

  const parent = await resolveProjectParentDir(parentDir);
  const projectDir = path.join(parent, slug);
  if (await pathExists(projectDir)) {
    const err = new Error(`Project folder already exists: ${projectDir}`);
    err.code = 'PROJECT_EXISTS';
    throw err;
  }

  if (!(await pathExists(ENGINE_KIT_DIR))) {
    const err = new Error('Engine Content kit is missing from the tool install');
    err.code = 'ENGINE_KIT_MISSING';
    throw err;
  }

  const assetsDir = path.join(projectDir, 'assets');
  const projectArtDir = path.join(projectDir, 'project-art');
  const engineDest = path.join(assetsDir, ENGINE_CONTENT_ROOT);

  await fs.mkdir(assetsDir, { recursive: true });
  await copyDir(ENGINE_KIT_DIR, engineDest);

  for (const folder of PROJECT_CONTENT_SEED_FOLDERS) {
    await fs.mkdir(path.join(assetsDir, ...folder.split('/')), { recursive: true });
  }
  await fs.mkdir(path.join(assetsDir, PROJECT_CONTENT_ROOT), { recursive: true });

  const registry = await buildEngineOnlyRegistry();
  await atomicWriteJson(path.join(assetsDir, 'registry.json'), registry);

  const metaDir = path.join(projectArtDir, '.bb-art');
  await fs.mkdir(path.join(metaDir, 'thumbs'), { recursive: true });
  await atomicWriteJson(path.join(metaDir, 'library.json'), createEmptyLibrary());

  const projectMeta = {
    schemaVersion: PROJECT_JSON_SCHEMA,
    id: slug,
    slug,
    name: displayName,
    createdAt: Date.now(),
  };
  await atomicWriteJson(path.join(projectDir, 'project.json'), projectMeta);
  await atomicWriteJson(path.join(assetsDir, GAME_SETTINGS_REL), { ...DEFAULT_GAME_SETTINGS });

  active = {
    id: slug,
    name: displayName,
    slug,
    isDefault: false,
    assetsDir,
    projectArtDir,
    projectDir,
  };
  await writeActiveFile(active);
  await rememberKnownProject(active);
  applyRoots();
  return getActiveProject();
}

async function buildEngineOnlyRegistry() {
  const toolRegistryPath = path.join(DEFAULT_ASSETS_DIR, 'registry.json');
  let toolRegistry = { schemaVersion: 1, folders: [], assets: [] };
  try {
    toolRegistry = JSON.parse(await fs.readFile(toolRegistryPath, 'utf8'));
  } catch {
    /* fall through with empty */
  }

  const assets = (Array.isArray(toolRegistry.assets) ? toolRegistry.assets : []).filter((a) => (
    isUnderEngineContent(a?.path) || isUnderEngineContent(a?.folder)
  ));

  const folderSet = new Set([
    ENGINE_CONTENT_ROOT,
    PROJECT_CONTENT_ROOT,
    ...PROJECT_CONTENT_SEED_FOLDERS,
  ]);
  for (const a of assets) {
    if (a?.folder) folderSet.add(String(a.folder).replace(/\\/g, '/'));
    const p = String(a?.path || '').replace(/\\/g, '/');
    if (p.includes('/')) {
      const parts = p.split('/');
      for (let i = 1; i < parts.length; i += 1) {
        folderSet.add(parts.slice(0, i).join('/'));
      }
    }
  }
  try {
    const kinds = await fs.readdir(ENGINE_KIT_DIR);
    for (const kind of kinds) {
      if (kind.startsWith('.')) continue;
      folderSet.add(`${ENGINE_CONTENT_ROOT}/${kind}`);
    }
  } catch {
    /* ignore */
  }

  const folders = [...folderSet].sort((a, b) => a.localeCompare(b));
  return {
    schemaVersion: Number(toolRegistry.schemaVersion) || 1,
    folders,
    assets,
  };
}
