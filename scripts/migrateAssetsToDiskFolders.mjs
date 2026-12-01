/**
 * One-shot: move flat kind-bucket files into their Content Browser folder paths.
 *
 * Usage (from repo root):
 *   node scripts/migrateAssetsToDiskFolders.mjs
 *   node scripts/migrateAssetsToDiskFolders.mjs --dry-run
 *
 * Leaves previews/ alone. Creates destination folders as needed.
 * Updates public/assets/registry.json paths + folders.
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const ASSETS = path.join(ROOT, 'public', 'assets');
const REGISTRY = path.join(ASSETS, 'registry.json');
const DRY = process.argv.includes('--dry-run');

const KIND_BUCKETS = new Set(['textures', 'meshes', 'materials', 'prefabs', 'lensflares']);

function toPosix(p) {
  return String(p || '').replace(/\\/g, '/');
}

function isUnderBucket(rel) {
  const p = toPosix(rel);
  const root = p.split('/')[0];
  return KIND_BUCKETS.has(root);
}

function folderParent(rel) {
  const p = toPosix(rel);
  const i = p.lastIndexOf('/');
  return i < 0 ? '' : p.slice(0, i);
}

/** Reject mistaken folder names that look like files (e.g. Textures/foo.jpg). */
function isSaneFolder(folder) {
  const f = toPosix(folder);
  if (!f) return false;
  const base = f.slice(f.lastIndexOf('/') + 1);
  return !/\.(png|jpe?g|webp|gif|glb|gltf|json|hdr|exr|ktx2)$/i.test(base);
}

function samePathIgnoreCase(a, b) {
  return toPosix(a).toLowerCase() === toPosix(b).toLowerCase();
}

async function main() {
  const raw = await fs.readFile(REGISTRY, 'utf8');
  const registry = JSON.parse(raw);
  const assets = Array.isArray(registry.assets) ? registry.assets : [];
  const folderSet = new Set(Array.isArray(registry.folders) ? registry.folders : []);
  let moved = 0;
  let skipped = 0;

  for (const asset of assets) {
    const oldPath = toPosix(asset.path);
    if (!oldPath || oldPath.startsWith('previews/')) {
      skipped += 1;
      continue;
    }
    const folder = toPosix(asset.folder || '').replace(/^\/+|\/+$/g, '');
    if (!folder || !isSaneFolder(folder)) {
      skipped += 1;
      continue;
    }
    // Already living under its folder path.
    if (folderParent(oldPath) === folder) {
      skipped += 1;
      continue;
    }

    const base = oldPath.slice(oldPath.lastIndexOf('/') + 1);
    const nextPath = `${folder}/${base}`;
    if (nextPath === oldPath) {
      skipped += 1;
      continue;
    }
    // Case-only path change (textures↔Textures): keep on-disk kind-bucket casing.
    if (samePathIgnoreCase(nextPath, oldPath)) {
      skipped += 1;
      continue;
    }

    const fromAbs = path.join(ASSETS, ...oldPath.split('/'));
    const toAbs = path.join(ASSETS, ...nextPath.split('/'));

    console.log(`${DRY ? '[dry] ' : ''}${oldPath} -> ${nextPath}`);
    if (!DRY) {
      await fs.mkdir(path.dirname(toAbs), { recursive: true });
      try {
        await fs.rename(fromAbs, toAbs);
      } catch (err) {
        if (err?.code === 'ENOENT') {
          console.warn(`  missing source, updating registry only: ${oldPath}`);
        } else {
          throw err;
        }
      }
      asset.path = nextPath;
      asset.folder = folder;
      asset.updatedAt = Date.now();
      folderSet.add(folder);
      const parts = folder.split('/');
      for (let i = 1; i <= parts.length; i += 1) {
        folderSet.add(parts.slice(0, i).join('/'));
      }
    }
    moved += 1;
  }

  if (!DRY) {
    // Ensure Controllers folder + entries exist in folders list.
    folderSet.add('Controllers');
    registry.folders = [...folderSet];
    registry.assets = assets;
    await fs.writeFile(REGISTRY, `${JSON.stringify(registry, null, 2)}\n`, 'utf8');
  }

  console.log(`Done. moved=${moved} skipped=${skipped} dryRun=${DRY}`);
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
