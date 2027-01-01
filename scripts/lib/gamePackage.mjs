/**
 * File-system half of dependency-based game packaging (the decision logic is the pure
 * `src/assets/gamePackagePlan.js`). Reads `public/` and `dist/`, never writes to them.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { createDependencyIndex } from '../../src/assets/assetDependencies.js';
import { normalizeRegistry } from '../../src/assets/AssetRegistry.js';
import { byCodeUnit, filterRegistryForPackage, planGamePackage } from '../../src/assets/gamePackagePlan.js';
import { normalizeGameSettings, normalizeStartingMapRef } from '../../src/core/gameSettings.js';
import { scanAssetReferences } from '../../vite-plugins/assetReferenceScan.js';

export const MANIFEST_NAME = 'package-manifest.json';

/** Output directories we are willing to create or clean. Anything else is refused. */
export function assertSafeOutDir(root, outDir) {
  const out = path.resolve(root, outDir);
  const rel = path.relative(root, out).replace(/\\/g, '/');
  const protectedTop = ['', 'public', 'src', 'dist', 'docs', 'scripts', 'vite-plugins', 'node_modules', '.git', 'project-art', 'projects', 'reference'];
  const top = rel.split('/')[0];
  if (rel.startsWith('..') || path.isAbsolute(rel)) {
    throw new Error(`--out must be inside the repository (got ${outDir}).`);
  }
  if (protectedTop.includes(rel) || (rel.split('/').length === 1 && protectedTop.includes(top))) {
    throw new Error(`--out "${outDir}" is a source or build directory and will not be touched.`);
  }
  const publicDir = path.join(root, 'public');
  if (out === publicDir || out.startsWith(`${publicDir}${path.sep}`)) {
    throw new Error('--out must not be inside public/.');
  }
  return out;
}

/** An existing output dir is only cleaned when it is empty or was produced by this tool. */
export function prepareOutDir(out) {
  if (fs.existsSync(out)) {
    const entries = fs.readdirSync(out);
    if (entries.length && !entries.includes(MANIFEST_NAME)) {
      throw new Error(`${out} exists, is not empty and has no ${MANIFEST_NAME}; refusing to clean it.`);
    }
    fs.rmSync(out, { recursive: true, force: true });
  }
  fs.mkdirSync(out, { recursive: true });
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

export async function loadProject({ root }) {
  const publicDir = path.join(root, 'public');
  const assetsDir = path.join(publicDir, 'assets');
  const registryRaw = JSON.parse(fs.readFileSync(path.join(assetsDir, 'registry.json'), 'utf8'));
  const registry = normalizeRegistry(registryRaw);
  const graph = await scanAssetReferences({
    registry: registryRaw,
    assetsDir,
    charactersDir: path.join(publicDir, 'characters'),
    animationsDir: path.join(publicDir, 'animations'),
  });
  let settings = normalizeGameSettings({});
  try { settings = normalizeGameSettings(JSON.parse(fs.readFileSync(path.join(assetsDir, 'game-settings.json'), 'utf8'))); } catch { /* unset */ }
  return { publicDir, registryRaw, registry, index: createDependencyIndex(graph), graph, settings };
}

function makeFs(publicDir) {
  const fileInfo = (rel) => {
    try {
      const abs = path.resolve(publicDir, rel);
      if (!abs.startsWith(publicDir + path.sep)) return null;
      const st = fs.statSync(abs);
      return st.isFile() ? { size: st.size } : null;
    } catch { return null; }
  };
  const listFiles = (prefix) => {
    const base = path.resolve(publicDir, prefix);
    if (!base.startsWith(publicDir + path.sep) || !fs.existsSync(base)) return [];
    const out = [];
    const walk = (d) => {
      for (const e of fs.readdirSync(d, { withFileTypes: true })) {
        const p = path.join(d, e.name);
        if (e.isDirectory()) walk(p);
        else out.push(path.relative(publicDir, p).replace(/\\/g, '/'));
      }
    };
    walk(base);
    return out.sort();
  };
  return { fileInfo, listFiles };
}

/**
 * Build the plan (dry-run safe: reads only).
 * @param {{ root: string, entries?: string[], includes?: string[], includeFolders?: string[], distDir?: string }} opts
 */
export async function preparePackage({ root, entries = [], includes = [], includeFolders = [], distDir = 'dist' }) {
  const project = await loadProject({ root });
  const { fileInfo, listFiles } = makeFs(project.publicDir);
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

/** Write the package. Source files are only ever read. */
export function writePackage({ prepared, out }) {
  const { plan, project, buildFiles, dist, publicDir } = prepared;
  prepareOutDir(out);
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

  for (const f of plan.files) {
    if (f.path === 'assets/game-settings.json' && prepared.packagedStartingMap) {
      const src = path.join(publicDir, ...f.path.split('/'));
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
    copy(path.join(publicDir, ...f.path.split('/')), f.path, { kind: f.kind, reason: f.reason, assetIds: f.assetIds });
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
    hosting: 'Serve this folder from the site root (the player uses absolute /assets, /characters, /animations and /vendor URLs).',
    entries: plan.roots,
    counts: plan.counts,
    totals: { files: manifestFiles.length, bytes: manifestFiles.reduce((n, f) => n + f.bytes, 0) },
    warnings: plan.warnings,
    files: manifestFiles,
  };
  fs.writeFileSync(path.join(out, MANIFEST_NAME), `${JSON.stringify(manifest, null, 2)}\n`);
  return manifest;
}
