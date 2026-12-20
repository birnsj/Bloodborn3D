/**
 * Import Unity Labs Paris CC0 VFX flipbook sheets into Engine Content.
 *
 *   node scripts/import-unity-labs-vfx-flipbooks.mjs
 *
 * Downloads the assembled Flipbooks zips from
 * https://unity.com/blog/engine-platform/free-vfx-image-sequences-flipbooks
 * (CC0). Each zip holds one TGA sheet; the TGA is converted to PNG. EXR / TGA
 * frame sequences are not imported. Sheets land in
 * Engine Content/Textures/Particles/Flipbooks/<category>, using the particle
 * library categories Fire, Smoke and Gas, and Combat.
 * Files are tex_particle_unity_*.png; registry entries are upserted.
 * Idempotent on stable ids. Zip downloads are cached under the OS temp dir.
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateSync, crc32 } from 'node:zlib';
import { coverageFromRgba, spriteSheetCellCoverage, trailingFrameCount } from '../src/assets/spriteSheetDetect.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const ASSETS = path.join(ROOT, 'public', 'assets');
const REGISTRY_PATH = path.join(ASSETS, 'registry.json');
const FLIPBOOK_FOLDER = 'Engine Content/Textures/Particles/Flipbooks';
const LICENSE = 'CC0 1.0 Unity Labs Paris VFX image sequences and flipbooks (unity.com/blog/engine-platform/free-vfx-image-sequences-flipbooks)';
const SOURCE = 'unity_labs_paris_vfx_flipbooks';
const BASE = 'https://unity3d.com/files/labs/downloads/vfx/assets01';
const CACHE = path.join(os.tmpdir(), 'bloodbound-unity-labs-flipbooks');

/**
 * `zip` is the Flipbooks zip name when it differs from the folder name.
 * Categories match Project Content particle samples.
 */
const SOURCES = [
  { folder: 'CandleSmoke01', id: 'candle_smoke_01', name: 'Candle Smoke 01', category: 'Smoke and Gas' },
  { folder: 'Cloud01', id: 'cloud_01', name: 'Cloud 01', category: 'Smoke and Gas' },
  { folder: 'Cloud02', id: 'cloud_02', name: 'Cloud 02', category: 'Smoke and Gas' },
  { folder: 'Cloud03', id: 'cloud_03', name: 'Cloud 03', category: 'Smoke and Gas' },
  { folder: 'Cloud04', id: 'cloud_04', name: 'Cloud 04', category: 'Smoke and Gas' },
  { folder: 'DiscSmoke01', id: 'disc_smoke_01', name: 'Disc Smoke 01', category: 'Smoke and Gas' },
  { folder: 'WispySmoke01', id: 'wispy_smoke_01', name: 'Wispy Smoke 01', category: 'Smoke and Gas' },
  { folder: 'WispySmoke02', id: 'wispy_smoke_02', name: 'Wispy Smoke 02', category: 'Smoke and Gas' },
  { folder: 'WispySmoke03', id: 'wispy_smoke_03', name: 'Wispy Smoke 03', category: 'Smoke and Gas' },
  { folder: 'WispySmoke03b', id: 'wispy_smoke_03b', name: 'Wispy Smoke 03b', category: 'Smoke and Gas' },
  { folder: 'FireBall01', id: 'fire_ball_01', name: 'Fire Ball 01', category: 'Fire' },
  { folder: 'FireBall02', id: 'fire_ball_02', name: 'Fire Ball 02', category: 'Fire' },
  { folder: 'FireBall03', id: 'fire_ball_03', name: 'Fire Ball 03', category: 'Fire' },
  { folder: 'FireBall04', id: 'fire_ball_04', name: 'Fire Ball 04', category: 'Fire' },
  { folder: 'Flame02', id: 'flame_02', name: 'Flame 02', category: 'Fire' },
  // The TGA names say 16x4, but both sheets are packed as 16 columns by 5 rows.
  { folder: 'Flame02-temperature', id: 'flame_02_temperature', name: 'Flame 02 Temperature', category: 'Fire', grid: { columns: 16, rows: 5 } },
  { folder: 'Flame03', id: 'flame_03', name: 'Flame 03', category: 'Fire' },
  { folder: 'Flame03-hollow', id: 'flame_03_hollow', name: 'Flame 03 Hollow', category: 'Fire', grid: { columns: 16, rows: 5 } },
  {
    folder: 'SmallFlame01-temperature',
    zip: 'SmallFlame01-flipbooks.zip',
    id: 'small_flame_01',
    name: 'Small Flame 01',
    category: 'Fire',
    // The TGA name says 16x4, but the pixels are packed as 15 columns by 4 rows.
    grid: { columns: 15, rows: 4 },
  },
  {
    folder: 'SmallFlame01-smaller-temperature',
    zip: 'SmallFlame01-smaller-flipbooks.zip',
    id: 'small_flame_01_smaller',
    name: 'Small Flame 01 Smaller',
    category: 'Fire',
    grid: { columns: 15, rows: 4 },
  },
  {
    folder: 'SmallFlame01-mini-temperature',
    zip: 'SmallFlame01-mini-flipbooks.zip',
    id: 'small_flame_01_mini',
    name: 'Small Flame 01 Mini',
    category: 'Fire',
    grid: { columns: 15, rows: 4 },
  },
  { folder: 'Explosion00', id: 'explosion_00', name: 'Explosion 00', category: 'Combat' },
  { folder: 'Explosion01', id: 'explosion_01', name: 'Explosion 01', category: 'Combat' },
  { folder: 'Explosion01-light', id: 'explosion_01_light', name: 'Explosion 01 Light', category: 'Combat' },
  {
    folder: 'Explosion01-light-nofire',
    id: 'explosion_01_light_nofire',
    name: 'Explosion 01 Light No Fire',
    category: 'Combat',
  },
  { folder: 'Explosion01-nofire', id: 'explosion_01_nofire', name: 'Explosion 01 No Fire', category: 'Combat' },
  { folder: 'Explosion02', id: 'explosion_02', name: 'Explosion 02', category: 'Combat' },
  { folder: 'Explosion02HD', id: 'explosion_02_hd', name: 'Explosion 02 HD', category: 'Combat' },
];

function zipName(source) {
  return source.zip || `${source.folder}-flipbooks.zip`;
}

function zipUrl(source) {
  return `${BASE}/${source.folder}/${zipName(source)}`;
}

function categoryFolder(category) {
  return `${FLIPBOOK_FOLDER}/${category}`;
}

async function download(url, dest) {
  if (fs.existsSync(dest) && fs.statSync(dest).size > 0) return;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Download failed ${res.status}: ${url}`);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.writeFileSync(dest, Buffer.from(await res.arrayBuffer()));
}

function extractZip(zipFile, destDir) {
  fs.rmSync(destDir, { recursive: true, force: true });
  fs.mkdirSync(destDir, { recursive: true });
  const tar = spawnSync('tar', ['-xf', zipFile, '-C', destDir], { encoding: 'utf8' });
  if (tar.status !== 0) {
    throw new Error(`Could not extract ${zipFile}: ${tar.stderr || tar.stdout || tar.status}`);
  }
}

function findTga(dir) {
  const hits = [];
  const walk = (current) => {
    for (const name of fs.readdirSync(current)) {
      const full = path.join(current, name);
      if (fs.statSync(full).isDirectory()) walk(full);
      else if (name.toLowerCase().endsWith('.tga')) hits.push(full);
    }
  };
  walk(dir);
  if (hits.length !== 1) throw new Error(`Expected one TGA in ${dir}, found ${hits.length}`);
  return hits[0];
}

/** Grid from Unity's sheet name, e.g. CandleSmoke01_20x4.tga. */
function gridFromTgaName(fileName) {
  const m = String(fileName).match(/_(\d{1,2})x(\d{1,2})\.tga$/i);
  if (!m) throw new Error(`No grid in TGA name: ${fileName}`);
  return { columns: Number(m[1]), rows: Number(m[2]) };
}

/** Uncompressed true-colour TGA (type 2), 24 or 32 bpp, as top-left RGBA. */
function decodeTga(buf) {
  if (buf.length < 18) throw new Error('TGA too small');
  const idLen = buf[0];
  const type = buf[2];
  const width = buf[12] | (buf[13] << 8);
  const height = buf[14] | (buf[15] << 8);
  const bpp = buf[16];
  const desc = buf[17];
  if (type !== 2 || (bpp !== 24 && bpp !== 32) || width < 1 || height < 1) {
    throw new Error(`Unsupported TGA type ${type} ${bpp}bpp ${width}x${height}`);
  }
  const bytesPer = bpp / 8;
  const start = 18 + idLen;
  const need = start + width * height * bytesPer;
  if (buf.length < need) throw new Error('TGA pixel data truncated');
  const topOrigin = (desc & 0x20) !== 0;
  const rgba = Buffer.alloc(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    const srcY = topOrigin ? y : height - 1 - y;
    for (let x = 0; x < width; x += 1) {
      const s = start + (srcY * width + x) * bytesPer;
      const o = (y * width + x) * 4;
      rgba[o] = buf[s + 2];
      rgba[o + 1] = buf[s + 1];
      rgba[o + 2] = buf[s];
      rgba[o + 3] = bpp === 32 ? buf[s + 3] : 255;
    }
  }
  return { width, height, rgba, bpp };
}

function pngChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])) >>> 0);
  return Buffer.concat([len, typeBuf, data, crc]);
}

function encodePng(width, height, rgba) {
  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y += 1) {
    raw[y * (stride + 1)] = 0;
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, y * stride + stride);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', deflateSync(raw)),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

function frameCountOf(rgba, width, height, sheet) {
  const coverage = coverageFromRgba(rgba, width, height);
  return trailingFrameCount(spriteSheetCellCoverage(coverage, width, height, sheet));
}

function upsertRegistry(entries, folders) {
  const reg = JSON.parse(fs.readFileSync(REGISTRY_PATH, 'utf8'));
  if (!Array.isArray(reg.assets)) reg.assets = [];
  if (!Array.isArray(reg.folders)) reg.folders = [];
  for (const folder of folders) {
    if (!reg.folders.includes(folder)) reg.folders.push(folder);
  }

  const byId = new Map(reg.assets.map((a) => [a.id, a]));
  const now = Date.now();
  let added = 0;
  let updated = 0;

  for (const entry of entries) {
    const prev = byId.get(entry.id);
    if (prev) {
      Object.assign(prev, entry, {
        createdAt: prev.createdAt || now,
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

async function main() {
  fs.mkdirSync(CACHE, { recursive: true });
  const registryEntries = [];
  const folders = new Set([FLIPBOOK_FOLDER]);

  for (const source of SOURCES) {
    const url = zipUrl(source);
    const zipFile = path.join(CACHE, zipName(source));
    const extractDir = path.join(CACHE, source.folder);
    await download(url, zipFile);
    extractZip(zipFile, extractDir);
    const tgaPath = findTga(extractDir);
    const tgaName = path.basename(tgaPath);
    const grid = source.grid || gridFromTgaName(tgaName);
    const decoded = decodeTga(fs.readFileSync(tgaPath));
    const frameCount = frameCountOf(decoded.rgba, decoded.width, decoded.height, grid);
    const png = encodePng(decoded.width, decoded.height, decoded.rgba);

    const id = `tex_particle_unity_${source.id}`;
    const folder = categoryFolder(source.category);
    folders.add(folder);
    const fileName = `${id}.png`;
    const relPath = `${folder}/${fileName}`;
    const outDir = path.join(ASSETS, ...folder.split('/'));
    fs.mkdirSync(outDir, { recursive: true });
    const dest = path.join(outDir, fileName);
    fs.writeFileSync(dest, png);

    registryEntries.push({
      id,
      kind: 'texture',
      name: `${source.name} (${grid.columns}×${grid.rows} sheet)`,
      folder,
      path: relPath,
      originalName: tgaName,
      tags: ['unity', 'particle', 'vfx', 'cc0', 'flipbook'],
      meta: {
        format: 'png',
        bytes: png.length,
        license: LICENSE,
        source: SOURCE,
        sourcePath: `${source.folder}/${zipName(source)}`,
        sourceUrl: url,
        width: decoded.width,
        height: decoded.height,
        spriteSheet: { columns: grid.columns, rows: grid.rows, frameCount },
      },
    });
    console.log('wrote', relPath, `${decoded.width}x${decoded.height}`, `${grid.columns}x${grid.rows}`, `${frameCount} frames`);
  }

  const result = upsertRegistry(registryEntries, [...folders]);
  console.log(
    `Done: ${result.total} textures (${result.added} added, ${result.updated} updated) → ${FLIPBOOK_FOLDER}`,
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
