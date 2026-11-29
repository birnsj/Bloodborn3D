/**
 * Regenerate CC0 procedural lensflare sprites (soft photographic look + black margin).
 * Usage: node scripts/generate-lensflare-textures.mjs
 *
 * Samplers live in src/lensflare/lensflareTextureRecipes.js (shared with the editor baker).
 */
import zlib from 'zlib';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  LENSFLARE_TEXTURE_RECIPES,
  LENSFLARE_TEXTURE_SIZE,
  recipeBorderMax,
} from '../src/lensflare/lensflareTextureRecipes.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT_DIR = path.resolve(__dirname, '../public/assets/textures');
const SIZE = LENSFLARE_TEXTURE_SIZE;

/** Seed files that ship with the project (overwrite in place). */
const SEED_RECIPE_IDS = new Set(['main', 'hex', 'ring']);

function crc32(buf) {
  let c = ~0;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return ~c >>> 0;
}

function chunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])));
  return Buffer.concat([len, typeBuf, data, crc]);
}

function writePng(filePath, size, sample) {
  const raw = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y++) {
    const row = y * (size * 4 + 1);
    raw[row] = 0;
    for (let x = 0; x < size; x++) {
      const v = Math.max(0, Math.min(255, Math.round(sample(x, y, size) * 255)));
      const i = row + 1 + x * 4;
      raw[i] = v;
      raw[i + 1] = v;
      raw[i + 2] = v;
      raw[i + 3] = 255;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  fs.writeFileSync(filePath, Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]));
}

fs.mkdirSync(OUT_DIR, { recursive: true });

for (const recipe of LENSFLARE_TEXTURE_RECIPES) {
  if (!SEED_RECIPE_IDS.has(recipe.id)) continue;
  const out = path.join(OUT_DIR, recipe.fileName);
  writePng(out, SIZE, recipe.sample);
  console.log(recipe.fileName, 'borderMax', recipeBorderMax(recipe.sample, SIZE).toFixed(4));
}
