/**
 * Import Kenney Particle Pack (CC0) PNGs into Engine Content textures.
 *
 *   node scripts/import-kenney-particle-textures.mjs [path-to-kenney_particle-pack.zip]
 *
 * Default zip: %USERPROFILE%/Downloads/kenney_particle-pack.zip
 * Writes Engine Content/Textures/Particles/tex_particle_*.png and upserts registry entries.
 * Skips the pack's Rotated/ variants (pre-rotated duplicates). Idempotent on stable ids.
 */
import { spawnSync } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const ASSETS = path.join(ROOT, 'public', 'assets');
const REGISTRY_PATH = path.join(ASSETS, 'registry.json');
const FOLDER = 'Engine Content/Textures/Particles';
const OUT_DIR = path.join(ASSETS, ...FOLDER.split('/'));

const DEFAULT_ZIP = path.join(
  process.env.USERPROFILE || process.env.HOME || '',
  'Downloads',
  'kenney_particle-pack.zip',
);

const zipPath = path.resolve(process.argv[2] || DEFAULT_ZIP);

function titleName(stem) {
  return stem
    .split('_')
    .map((part) => (part ? part[0].toUpperCase() + part.slice(1) : part))
    .join(' ');
}

function extractZip(zipFile, destDir) {
  const tar = spawnSync('tar', ['-xf', zipFile, '-C', destDir], {
    encoding: 'utf8',
    windowsHide: true,
  });
  if (tar.status === 0) return;

  const ps = spawnSync(
    'powershell',
    [
      '-NoProfile',
      '-Command',
      `Expand-Archive -LiteralPath '${zipFile.replace(/'/g, "''")}' -DestinationPath '${destDir.replace(/'/g, "''")}' -Force`,
    ],
    { encoding: 'utf8', windowsHide: true },
  );
  if (ps.status !== 0) {
    throw new Error(`Failed to extract zip: ${ps.stderr || tar.stderr || ps.stdout || tar.status}`);
  }
}

function collectTransparentPngs(rootDir) {
  const found = [];
  function walk(dir, rel = '') {
    for (const name of fs.readdirSync(dir)) {
      const full = path.join(dir, name);
      const nextRel = rel ? `${rel}/${name}` : name;
      const st = fs.statSync(full);
      if (st.isDirectory()) {
        walk(full, nextRel);
        continue;
      }
      if (!/\.png$/i.test(name)) continue;
      const posix = nextRel.replace(/\\/g, '/');
      if (!posix.includes('PNG (Transparent)/')) continue;
      if (posix.includes('/Rotated/')) continue;
      found.push({ full, stem: path.basename(name, path.extname(name)) });
    }
  }
  walk(rootDir);
  found.sort((a, b) => a.stem.localeCompare(b.stem));
  return found;
}

function upsertRegistry(entries) {
  const reg = JSON.parse(fs.readFileSync(REGISTRY_PATH, 'utf8'));
  if (!Array.isArray(reg.assets)) reg.assets = [];
  if (!Array.isArray(reg.folders)) reg.folders = [];
  if (!reg.folders.includes(FOLDER)) reg.folders.push(FOLDER);

  const byId = new Map(reg.assets.map((a) => [a.id, a]));
  const now = Date.now();
  let added = 0;
  let updated = 0;

  for (const entry of entries) {
    const prev = byId.get(entry.id);
    if (prev) {
      Object.assign(prev, entry, {
        createdAt: prev.createdAt || entry.createdAt || now,
        updatedAt: now,
      });
      updated += 1;
    } else {
      reg.assets.push({ ...entry, createdAt: now, updatedAt: now });
      added += 1;
    }
  }

  fs.writeFileSync(REGISTRY_PATH, `${JSON.stringify(reg, null, 2)}\n`, 'utf8');
  return { added, updated, total: entries.length };
}

function main() {
  if (!fs.existsSync(zipPath)) {
    console.error(`Zip not found: ${zipPath}`);
    process.exit(1);
  }

  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'kenney-particle-'));
  try {
    extractZip(zipPath, tempRoot);
    const found = collectTransparentPngs(tempRoot);
    if (!found.length) {
      console.error('No PNG (Transparent) sprites found in zip (Rotated/ excluded).');
      process.exit(1);
    }

    fs.mkdirSync(OUT_DIR, { recursive: true });
    const registryEntries = [];

    for (const { full, stem } of found) {
      const id = `tex_particle_${stem}`;
      const fileName = `${id}.png`;
      const relPath = `${FOLDER}/${fileName}`;
      const dest = path.join(OUT_DIR, fileName);
      fs.copyFileSync(full, dest);
      const bytes = fs.statSync(dest).size;
      registryEntries.push({
        id,
        kind: 'texture',
        name: titleName(stem),
        folder: FOLDER,
        path: relPath,
        originalName: `${stem}.png`,
        tags: ['kenney', 'particle', 'cc0'],
        meta: {
          format: 'png',
          bytes,
          license: 'CC0 Kenney Particle Pack 1.1 (kenney.nl)',
          source: 'kenney_particle-pack',
        },
      });
      console.log('wrote', relPath);
    }

    const result = upsertRegistry(registryEntries);
    console.log(
      `Done: ${result.total} textures (${result.added} added, ${result.updated} updated) → ${FOLDER}`,
    );
  } finally {
    fs.rmSync(tempRoot, { recursive: true, force: true });
  }
}

main();
