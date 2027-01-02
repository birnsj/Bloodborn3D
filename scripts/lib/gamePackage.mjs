/**
 * File-system half of dependency-based game packaging (the decision logic is the pure
 * `src/assets/gamePackagePlan.js`). Reads project content and `dist/`, never writes to them.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createDependencyIndex } from '../../src/assets/assetDependencies.js';
import { normalizeRegistry } from '../../src/assets/AssetRegistry.js';
import { byCodeUnit, filterRegistryForPackage, planGamePackage } from '../../src/assets/gamePackagePlan.js';
import { normalizeGameSettings, normalizeStartingMapRef } from '../../src/core/gameSettings.js';
import { scanAssetReferences } from '../../vite-plugins/assetReferenceScan.js';

export const MANIFEST_NAME = 'package-manifest.json';
export const PACKAGE_STAGING_SUFFIX = '.bb-package-staging';
export const PACKAGE_BACKUP_SUFFIX = '.bb-package-backup';
export const PLAY_LAUNCHER_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'package-play');
export const PLAY_LAUNCHER_FILES = [
  { name: 'Play.bat', reason: 'Windows launcher: starts the local server and opens the game' },
  { name: 'play-server.mjs', reason: 'local static server used by Play.bat' },
];

const PROTECTED_REPO_TOP = [
  '', 'public', 'src', 'dist', 'docs', 'scripts', 'vite-plugins', 'node_modules', '.git',
  'project-art', 'projects', 'reference',
];

function samePath(a, b) {
  const left = path.resolve(String(a || ''));
  const right = path.resolve(String(b || ''));
  if (process.platform === 'win32') return left.toLowerCase() === right.toLowerCase();
  return left === right;
}

function isInside(root, candidate) {
  if (!root) return false;
  const r = path.resolve(root);
  const c = path.resolve(candidate);
  if (samePath(r, c)) return true;
  const prefix = r.endsWith(path.sep) ? r : `${r}${path.sep}`;
  if (process.platform === 'win32') {
    return c.toLowerCase().startsWith(prefix.toLowerCase());
  }
  return c.startsWith(prefix);
}

function isFsRoot(abs) {
  const resolved = path.resolve(abs);
  return samePath(resolved, path.parse(resolved).root);
}

function systemProtectedRoots() {
  if (process.platform === 'win32') {
    return [
      process.env.SystemRoot,
      process.env.windir,
      process.env.ProgramFiles,
      process.env['ProgramFiles(x86)'],
      process.env.ProgramW6432,
    ].filter(Boolean);
  }
  return ['/bin', '/boot', '/dev', '/etc', '/lib', '/lib64', '/proc', '/sbin', '/sys', '/usr', '/var'];
}

/** Map a package-relative path onto the public tree or the active project's assets root. */
export function resolvePackageSource(rel, { publicDir, assetsDir }) {
  const safe = String(rel || '').replace(/\\/g, '/');
  if (safe.startsWith('assets/fonts/')) return path.join(publicDir, ...safe.split('/'));
  if (safe.startsWith('assets/')) return path.join(assetsDir, ...safe.slice('assets/'.length).split('/'));
  return path.join(publicDir, ...safe.split('/'));
}

/**
 * Output directories we are willing to create or replace.
 * Relative paths resolve against the tool root. Absolute paths may be anywhere on this PC
 * as long as they are not a drive root, a system folder, or a source / project / build tree.
 *
 * @param {string} root tool repository root
 * @param {string} outDir
 * @param {{ assetsDir?: string|null, projectDir?: string|null }} [options]
 */
export function assertSafeOutDir(root, outDir, options = {}) {
  const raw = String(outDir || '').trim();
  if (!raw) throw new Error('Choose a destination folder.');
  if (raw.includes('\0')) throw new Error('Destination path is invalid.');

  const out = path.isAbsolute(raw) ? path.resolve(raw) : path.resolve(root, raw);
  if (isFsRoot(out)) {
    throw new Error(`"${out}" is a drive root and will not be used as a package destination.`);
  }
  if (samePath(out, root)) {
    throw new Error(`--out "${outDir}" is a source or build directory and will not be touched.`);
  }

  const rel = path.relative(root, out).replace(/\\/g, '/');
  const insideRepo = rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel));
  if (insideRepo) {
    const top = rel.split('/')[0];
    if (PROTECTED_REPO_TOP.includes(rel) || (rel.split('/').length === 1 && PROTECTED_REPO_TOP.includes(top))) {
      throw new Error(`--out "${outDir}" is a source or build directory and will not be touched.`);
    }
  }

  const publicDir = path.join(root, 'public');
  if (isInside(publicDir, out)) {
    throw new Error('--out must not be inside public/.');
  }

  const protectedTrees = [
    path.join(root, 'src'),
    path.join(root, 'dist'),
    path.join(root, 'docs'),
    path.join(root, 'scripts'),
    path.join(root, 'vite-plugins'),
    path.join(root, 'node_modules'),
    path.join(root, '.git'),
    path.join(root, 'project-art'),
    path.join(root, 'projects'),
    path.join(root, 'reference'),
    path.join(root, '.editor-local'),
    path.join(publicDir, 'characters'),
    path.join(publicDir, 'animations'),
    options.assetsDir,
    options.projectDir,
  ].filter(Boolean);

  for (const tree of protectedTrees) {
    if (isInside(tree, out)) {
      throw new Error(`--out "${outDir}" is a source or project directory and will not be touched.`);
    }
  }

  for (const sys of systemProtectedRoots()) {
    if (isInside(sys, out)) {
      throw new Error(`"${out}" is a system folder and will not be used as a package destination.`);
    }
  }

  const home = os.homedir();
  if (home && samePath(out, home)) {
    throw new Error('The home folder will not be used as a package destination. Choose or create a folder inside it.');
  }

  return out;
}

/** Refuse a destination that is a file, or a non-empty folder this tool did not produce. */
export function assertOutDirWritable(out) {
  if (!fs.existsSync(out)) return;
  const st = fs.statSync(out);
  if (!st.isDirectory()) {
    throw new Error(`${out} is a file, not a folder.`);
  }
  const entries = fs.readdirSync(out);
  if (entries.length && !entries.includes(MANIFEST_NAME)) {
    throw new Error(`${out} exists, is not empty and has no ${MANIFEST_NAME}; refusing to clean it.`);
  }
}

/** An existing output dir is only cleaned when it is empty or was produced by this tool. */
export function prepareOutDir(out) {
  assertOutDirWritable(out);
  if (fs.existsSync(out)) {
    fs.rmSync(out, { recursive: true, force: true });
  }
  fs.mkdirSync(out, { recursive: true });
}

/**
 * Content URLs a full build requests and a correct package does not. The player loads every prefab document its
 * registry lists, and the packaged registry lists only the reachable ones. Decided by registry kind, not folder.
 */
export function unreferencedPrefabFetches(urls, fullRegistry, packageRegistry) {
  const shipped = new Set(packageRegistry.assets.map((a) => a.path));
  const prefabs = new Set(fullRegistry.assets.filter((a) => a.kind === 'prefab').map((a) => a.path));
  return urls.filter((url) => {
    const rel = decodeURIComponent(url).replace(/^\/assets\//, '');
    return prefabs.has(rel) && !shipped.has(rel);
  });
}

export function dirBytes(dir) {
  let total = 0;
  let count = 0;
  const walk = (d) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) walk(p);
      else { total += fs.statSync(p).size; count += 1; }
    }
  };
  if (fs.existsSync(dir)) walk(dir);
  return { bytes: total, files: count };
}

/** Files of the production build the standalone player needs: its HTML plus the transitive chunk graph. */
export function collectBuildClosure({ entryHtmlText, readText, assetNames }) {
  const out = new Set();
  const queue = [];
  const add = (name) => { if (assetNames.has(name) && !out.has(name)) { out.add(name); queue.push(name); } };
  for (const m of entryHtmlText.matchAll(/(?:src|href)="\/assets\/([^"/]+)"/g)) add(m[1]);
  while (queue.length) {
    const name = queue.shift();
    if (!/\.(?:js|css)$/.test(name)) continue;
    // Chunks name each other as "./x.js", `import("./x.js")` and in Vite's preload map ("assets/x.js").
    for (const m of readText(name).matchAll(/[A-Za-z0-9_~.-]+\.(?:js|css|wasm)\b/g)) add(m[0]);
  }
  return [...out].sort().map((n) => `assets/${n}`);
}

/**
 * @param {{ root: string, assetsDir?: string|null }} opts
 */
export async function loadProject({ root, assetsDir = null }) {
  const publicDir = path.join(root, 'public');
  const resolvedAssets = path.resolve(assetsDir || path.join(publicDir, 'assets'));
  const registryRaw = JSON.parse(fs.readFileSync(path.join(resolvedAssets, 'registry.json'), 'utf8'));
  const registry = normalizeRegistry(registryRaw);
  const graph = await scanAssetReferences({
    registry: registryRaw,
    assetsDir: resolvedAssets,
    charactersDir: path.join(publicDir, 'characters'),
    animationsDir: path.join(publicDir, 'animations'),
  });
  let settings = normalizeGameSettings({});
  try { settings = normalizeGameSettings(JSON.parse(fs.readFileSync(path.join(resolvedAssets, 'game-settings.json'), 'utf8'))); } catch { /* unset */ }
  return {
    publicDir,
    assetsDir: resolvedAssets,
    registryRaw,
    registry,
    index: createDependencyIndex(graph),
    graph,
    settings,
  };
}

function makeFs({ publicDir, assetsDir }) {
  const fileInfo = (rel) => {
    try {
      const abs = resolvePackageSource(rel, { publicDir, assetsDir });
      const root = rel.replace(/\\/g, '/').startsWith('assets/') && !rel.replace(/\\/g, '/').startsWith('assets/fonts/')
        ? assetsDir
        : publicDir;
      if (!isInside(root, abs) && !samePath(root, abs)) return null;
      const st = fs.statSync(abs);
      return st.isFile() ? { size: st.size } : null;
    } catch { return null; }
  };
  const listFiles = (prefix) => {
    const sample = String(prefix || '').replace(/\\/g, '/');
    const clean = sample.replace(/\/+$/, '');
    if (!clean) return [];
    const dir = resolvePackageSource(clean, { publicDir, assetsDir });
    if (!fs.existsSync(dir)) return [];
    const underProjectAssets = clean.startsWith('assets/') && !clean.startsWith('assets/fonts/');
    const root = underProjectAssets ? assetsDir : publicDir;
    if (!isInside(root, dir) && !samePath(root, dir)) return [];
    const out = [];
    const walk = (d) => {
      for (const e of fs.readdirSync(d, { withFileTypes: true })) {
        const p = path.join(d, e.name);
        if (e.isDirectory()) walk(p);
        else {
          const fromRoot = path.relative(root, p).replace(/\\/g, '/');
          out.push(underProjectAssets ? `assets/${fromRoot}` : fromRoot);
        }
      }
    };
    walk(dir);
    return out.sort();
  };
  return { fileInfo, listFiles };
}

/**
 * Build the plan (dry-run safe: reads only).
 * @param {{ root: string, entries?: string[], includes?: string[], includeFolders?: string[], distDir?: string, assetsDir?: string|null }} opts
 */
export async function preparePackage({
  root,
  entries = [],
  includes = [],
  includeFolders = [],
  distDir = 'dist',
  assetsDir = null,
} = {}) {
  const project = await loadProject({ root, assetsDir });
  const { fileInfo, listFiles } = makeFs(project);
  const plan = planGamePackage({
    index: project.index,
    registry: project.registry,
    fileInfo,
    listFiles,
    entryLevels: entries,
    startingMap: project.settings.startingMap,
    includes,
    includeFolders,
  });

  const dist = path.resolve(root, distDir);
  const errors = [...plan.errors];
  let buildFiles = [];
  const playerHtml = path.join(dist, 'player.html');
  if (!fs.existsSync(playerHtml)) {
    errors.push(`${path.relative(root, playerHtml)} not found: run \`npm run build\` first.`);
  } else {
    const assetNames = new Set(fs.readdirSync(path.join(dist, 'assets'), { withFileTypes: true }).filter((e) => e.isFile()).map((e) => e.name));
    buildFiles = collectBuildClosure({
      entryHtmlText: fs.readFileSync(playerHtml, 'utf8'),
      readText: (n) => fs.readFileSync(path.join(dist, 'assets', n), 'utf8'),
      assetNames,
    });
    // The editor must never be reachable from the player's chunk graph.
    const editorChunk = buildFiles.find((f) => /\/main-[^/]+\.js$/.test(f));
    if (editorChunk) errors.push(`Player build closure reaches the editor entry chunk (${editorChunk}).`);
  }
  const firstEntryReason = entries.length ? `entry level (--entry ${entries[0]})` : null;
  const firstEntryRoot = firstEntryReason
    ? plan.roots.find((r) => r.reason === firstEntryReason)
    : null;
  return {
    project,
    plan: { ...plan, errors, ok: errors.length === 0 },
    buildFiles,
    dist,
    publicDir: project.publicDir,
    assetsDir: project.assetsDir,
    packagedStartingMap: firstEntryRoot
      ? normalizeStartingMapRef(project.index.node(firstEntryRoot.id)?.file || firstEntryRoot.name)
      : null,
  };
}

/**
 * Packaged Game Settings for a player started at "/". Default packaging keeps the project file.
 * Explicit --entry retargets Starting Map to that first entry; other fields stay as written.
 */
export function packagedGameSettingsJson(sourceText, packagedStartingMap) {
  if (!packagedStartingMap) return sourceText;
  const raw = JSON.parse(sourceText);
  const next = { ...raw, startingMap: packagedStartingMap };
  return `${JSON.stringify(next, null, 2)}\n`;
}

const sha256 = (file) => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');

function writePackageFiles({ prepared, out }) {
  const { plan, project, buildFiles, dist, publicDir, assetsDir } = prepared;
  const sourceRoot = { publicDir, assetsDir: assetsDir || path.join(publicDir, 'assets') };
  const manifestFiles = [];

  const copy = (src, rel, meta) => {
    const dst = path.join(out, ...rel.split('/'));
    fs.mkdirSync(path.dirname(dst), { recursive: true });
    fs.copyFileSync(src, dst);
    manifestFiles.push({ path: rel, bytes: fs.statSync(dst).size, sha256: sha256(dst), ...meta });
  };

  for (const rel of buildFiles) copy(path.join(dist, ...rel.split('/')), rel, { kind: 'build', reason: 'standalone player code (transitive chunk closure of player.html)' });
  copy(path.join(dist, 'player.html'), 'player.html', { kind: 'build', reason: 'standalone player entry page' });
  copy(path.join(dist, 'player.html'), 'index.html', { kind: 'build', reason: 'site root: the same player page, so the game starts at /' });
  for (const file of PLAY_LAUNCHER_FILES) {
    copy(path.join(PLAY_LAUNCHER_DIR, file.name), file.name, { kind: 'launcher', reason: file.reason });
  }

  for (const f of plan.files) {
    const src = resolvePackageSource(f.path, sourceRoot);
    if (f.path === 'assets/game-settings.json' && prepared.packagedStartingMap) {
      const dst = path.join(out, ...f.path.split('/'));
      fs.mkdirSync(path.dirname(dst), { recursive: true });
      fs.writeFileSync(dst, packagedGameSettingsJson(fs.readFileSync(src, 'utf8'), prepared.packagedStartingMap));
      manifestFiles.push({
        path: f.path,
        bytes: fs.statSync(dst).size,
        sha256: sha256(dst),
        kind: f.kind,
        reason: `runtime config: Game Settings (Starting Map set to packaged entry ${prepared.packagedStartingMap})`,
        assetIds: f.assetIds,
      });
      continue;
    }
    copy(src, f.path, { kind: f.kind, reason: f.reason, assetIds: f.assetIds });
  }

  // Filtered registry (generated, not copied): only the assets that ship.
  const reg = filterRegistryForPackage(project.registryRaw, plan.registryIds);
  const regPath = path.join(out, 'assets', 'registry.json');
  fs.mkdirSync(path.dirname(regPath), { recursive: true });
  fs.writeFileSync(regPath, `${JSON.stringify(reg, null, 2)}\n`);
  manifestFiles.push({ path: 'assets/registry.json', bytes: fs.statSync(regPath).size, sha256: sha256(regPath), kind: 'registry', reason: `generated: registry filtered to the ${plan.registryIds.length} packaged assets (source registry untouched)` });

  manifestFiles.sort((a, b) => byCodeUnit(a.path, b.path));
  const manifest = {
    schemaVersion: 1,
    tool: 'scripts/package-game.mjs',
    hosting: 'Serve this folder from the site root (the player uses absolute /assets, /characters, /animations and /vendor URLs). On Windows, double-click Play.bat.',
    entries: plan.roots,
    counts: plan.counts,
    totals: { files: manifestFiles.length, bytes: manifestFiles.reduce((n, f) => n + f.bytes, 0) },
    warnings: plan.warnings,
    files: manifestFiles,
  };
  fs.writeFileSync(path.join(out, MANIFEST_NAME), `${JSON.stringify(manifest, null, 2)}\n`);
  return manifest;
}

function swapPackageDir(staging, out) {
  const backup = `${out}${PACKAGE_BACKUP_SUFFIX}`;
  if (fs.existsSync(backup)) fs.rmSync(backup, { recursive: true, force: true });
  const hadOut = fs.existsSync(out);
  try {
    if (hadOut) fs.renameSync(out, backup);
    fs.renameSync(staging, out);
    if (hadOut) fs.rmSync(backup, { recursive: true, force: true });
  } catch (err) {
    if (!fs.existsSync(out) && fs.existsSync(backup)) {
      try { fs.renameSync(backup, out); } catch { /* restore best-effort */ }
    }
    throw err;
  }
}

/**
 * Write the package. Source files are only ever read.
 * The destination is replaced only after the new files are complete, so a failed write
 * leaves the previous successful package in place.
 */
export function writePackage({ prepared, out }) {
  assertOutDirWritable(out);
  const staging = `${out}${PACKAGE_STAGING_SUFFIX}`;
  fs.rmSync(staging, { recursive: true, force: true });
  fs.mkdirSync(staging, { recursive: true });
  try {
    const manifest = writePackageFiles({ prepared, out: staging });
    swapPackageDir(staging, out);
    return manifest;
  } catch (err) {
    fs.rmSync(staging, { recursive: true, force: true });
    throw err;
  }
}
