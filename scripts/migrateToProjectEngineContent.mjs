#!/usr/bin/env node
/**
 * Migrate public/assets into Project Content/ and Engine Content/ trees.
 *
 * Usage:
 *   node scripts/migrateToProjectEngineContent.mjs --dry-run
 *   node scripts/migrateToProjectEngineContent.mjs
 *
 * Moves registry assets (except previews/) and rewrites folder + path.
 * Then moves leftover on-disk trees that match known kind roots.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  classifyContentScope,
  remapContentFolder,
  remapContentAssetPath,
  PROJECT_CONTENT_ROOT,
  ENGINE_CONTENT_ROOT,
} from '../src/assets/projectEngineContent.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const ASSETS = path.join(ROOT, 'public', 'assets');
const REGISTRY = path.join(ASSETS, 'registry.json');

const dryRun = process.argv.includes('--dry-run');

const KIND_ROOTS = [
  'Meshes',
  'Materials',
  'Textures',
  'HDRIs',
  'Skyboxes',
  'Sounds',
  'Videos',
  'Characters',
  'Environments',
  'Prefabs',
  'Levels',
  'Controllers',
  'Lensflares',
  'AI Assets',
  'Misc',
];

function toPosix(p) {
  return String(p || '').replace(/\\/g, '/');
}

function ensureDir(dir) {
  if (!dryRun) fs.mkdirSync(dir, { recursive: true });
}

function moveFile(fromAbs, toAbs) {
  if (fromAbs === toAbs) return { skipped: true, reason: 'same' };
  if (!fs.existsSync(fromAbs)) return { skipped: true, reason: 'missing-src' };
  ensureDir(path.dirname(toAbs));
  if (fs.existsSync(toAbs)) {
    if (path.resolve(fromAbs) === path.resolve(toAbs)) return { skipped: true, reason: 'same' };
    // Dest already has the file (partial prior run): drop the old copy so the tree is clean.
    if (!dryRun) {
      try {
        fs.unlinkSync(fromAbs);
      } catch {
        /* keep going — registry still remaps to dest */
      }
    }
    return { moved: true, reason: 'dest-exists-cleaned-src' };
  }
  if (!dryRun) fs.renameSync(fromAbs, toAbs);
  return { moved: true };
}

function isEmptyDir(dir) {
  try {
    return fs.readdirSync(dir).length === 0;
  } catch {
    return false;
  }
}

function removeEmptyParents(startDir, stopAt) {
  let cur = startDir;
  const stop = path.resolve(stopAt);
  while (cur && path.resolve(cur).startsWith(stop) && path.resolve(cur) !== stop) {
    if (!isEmptyDir(cur)) break;
    if (!dryRun) {
      try {
        fs.rmdirSync(cur);
      } catch {
        break;
      }
    }
    cur = path.dirname(cur);
  }
}

function loadRegistry() {
  const raw = fs.readFileSync(REGISTRY, 'utf8');
  return JSON.parse(raw);
}

function saveRegistry(data) {
  if (dryRun) return;
  fs.writeFileSync(REGISTRY, `${JSON.stringify(data, null, 2)}\n`, 'utf8');
}

function migrateRegistryAssets(registry) {
  const assets = Array.isArray(registry.assets) ? registry.assets : [];
  const stats = {
    assets: 0,
    moved: 0,
    pathRewrites: 0,
    folderRewrites: 0,
    skipped: 0,
    missing: 0,
    destExists: 0,
    byScope: { project: 0, engine: 0 },
  };
  const plan = [];

  for (const asset of assets) {
    stats.assets += 1;
    const oldFolder = toPosix(asset.folder || '');
    const oldPath = toPosix(asset.path || '');
    if (!oldPath || oldPath.startsWith('previews/')) {
      stats.skipped += 1;
      continue;
    }

    // Already under a content root with matching folder — leave alone.
    const scope = classifyContentScope(asset);
    stats.byScope[scope] = (stats.byScope[scope] || 0) + 1;
    const newFolder = remapContentFolder(oldFolder || guessFolderFromPath(oldPath), scope);
    const newPath = remapContentAssetPath(oldPath, oldFolder || guessFolderFromPath(oldPath), newFolder);

    if (newFolder === oldFolder && newPath === oldPath) {
      stats.skipped += 1;
      continue;
    }

    const fromAbs = path.join(ASSETS, ...oldPath.split('/'));
    const toAbs = path.join(ASSETS, ...newPath.split('/'));
    const result = moveFile(fromAbs, toAbs);
    plan.push({
      id: asset.id,
      scope,
      from: oldPath,
      to: newPath,
      folderFrom: oldFolder,
      folderTo: newFolder,
      ...result,
    });

    if (result.moved) {
      stats.moved += 1;
      removeEmptyParents(path.dirname(fromAbs), ASSETS);
    } else if (result.reason === 'missing-src') {
      // Still rewrite registry if dest already has the file (partial prior run).
      if (fs.existsSync(toAbs)) {
        stats.pathRewrites += 1;
      } else {
        stats.missing += 1;
      }
    } else if (result.reason === 'dest-exists') {
      stats.destExists += 1;
    } else if (result.skipped && result.reason === 'same') {
      stats.skipped += 1;
    }

    if (newFolder !== oldFolder) stats.folderRewrites += 1;
    if (newPath !== oldPath) stats.pathRewrites += 1;

    asset.folder = newFolder;
    asset.path = newPath;
  }

  return { stats, plan };
}

function guessFolderFromPath(p) {
  const parts = toPosix(p).split('/').filter(Boolean);
  if (parts.length <= 1) return '';
  // Prefer multi-segment folders when present (Levels/tutorials, …)
  if (parts[0] === 'Levels' && parts.length >= 3) {
    return parts.slice(0, -1).join('/');
  }
  if (parts.length === 2) return parts[0];
  return parts.slice(0, -1).join('/');
}

function moveLeftoverKindRoot(name, defaultScope) {
  const from = path.join(ASSETS, name);
  if (!fs.existsSync(from) || !fs.statSync(from).isDirectory()) return null;
  // If already empty or only empty dirs, skip
  const targetRoot = defaultScope === 'engine' ? ENGINE_CONTENT_ROOT : PROJECT_CONTENT_ROOT;
  const to = path.join(ASSETS, targetRoot, name);
  if (path.resolve(from) === path.resolve(to)) return null;
  ensureDir(path.dirname(to));
  if (fs.existsSync(to)) {
    // Merge: move children
    const children = fs.readdirSync(from);
    let moved = 0;
    for (const child of children) {
      const src = path.join(from, child);
      const dest = path.join(to, child);
      const r = moveFile(src, dest);
      if (r.moved) moved += 1;
    }
    if (isEmptyDir(from) && !dryRun) {
      try {
        fs.rmdirSync(from);
      } catch {
        /* ignore */
      }
    }
    return { name, merged: true, moved };
  }
  if (!dryRun) fs.renameSync(from, to);
  return { name, renamed: true };
}

function ensureContentRoots() {
  ensureDir(path.join(ASSETS, PROJECT_CONTENT_ROOT));
  ensureDir(path.join(ASSETS, ENGINE_CONTENT_ROOT));
}

function main() {
  if (!fs.existsSync(REGISTRY)) {
    console.error('Missing registry.json');
    process.exit(1);
  }
  console.log(dryRun ? '=== DRY RUN ===' : '=== MIGRATE ===');
  ensureContentRoots();

  const registry = loadRegistry();
  const { stats, plan } = migrateRegistryAssets(registry);

  // Leftover top-level kind roots (files not in registry).
  const leftover = [];
  const engineish = new Set(['Controllers', 'Skyboxes', 'Lensflares']);
  for (const name of KIND_ROOTS) {
    const scope = engineish.has(name) ? 'engine' : 'project';
    // Levels: split handled by registry; leftover tutorials → engine, else project
    if (name === 'Levels') {
      const levelsDir = path.join(ASSETS, 'Levels');
      if (fs.existsSync(levelsDir)) {
        const tutorials = path.join(levelsDir, 'tutorials');
        if (fs.existsSync(tutorials)) {
          const dest = path.join(ASSETS, ENGINE_CONTENT_ROOT, 'Levels', 'tutorials');
          ensureDir(path.dirname(dest));
          if (!fs.existsSync(dest)) {
            if (!dryRun) fs.renameSync(tutorials, dest);
            leftover.push({ name: 'Levels/tutorials', to: `${ENGINE_CONTENT_ROOT}/Levels/tutorials` });
          }
        }
        const r = moveLeftoverKindRoot('Levels', 'project');
        if (r) leftover.push(r);
      }
      continue;
    }
    const r = moveLeftoverKindRoot(name, scope);
    if (r) leftover.push(r);
  }

  saveRegistry(registry);

  console.log(JSON.stringify({ dryRun, stats, leftoverCount: leftover.length, sample: plan.slice(0, 12), leftover }, null, 2));
  console.log(`Wrote plan sample; total rewrites: ${plan.length}`);
}

main();
