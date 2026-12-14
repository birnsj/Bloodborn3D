/**
 * Bake the global Particle System Content Browser icon into Engine Content.
 *
 *   node scripts/generate-particle-icon.mjs
 *
 * Writes Engine Content/Textures/tex_icon_particle.png and upserts the registry entry.
 */
import zlib from 'zlib';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const ASSETS = path.join(ROOT, 'public', 'assets');
const FOLDER = 'Engine Content/Textures';
const ID = 'tex_icon_particle';
const FILE = `${ID}.png`;
const OUT = path.join(ASSETS, ...FOLDER.split('/'), FILE);
const REGISTRY_PATH = path.join(ASSETS, 'registry.json');
const SIZE = 128;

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

function writePng(filePath, size, rgba) {
  const raw = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y++) {
    const row = y * (size * 4 + 1);
    raw[row] = 0;
    for (let x = 0; x < size; x++) {
      const src = (y * size + x) * 4;
      const i = row + 1 + x * 4;
      raw[i] = rgba[src];
      raw[i + 1] = rgba[src + 1];
      raw[i + 2] = rgba[src + 2];
      raw[i + 3] = rgba[src + 3];
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]));
}

function paintSoftDisc(rgba, size, cx, cy, radius, r, g, b, a) {
  const r2 = radius * radius;
  const x0 = Math.max(0, Math.floor(cx - radius - 1));
  const x1 = Math.min(size - 1, Math.ceil(cx + radius + 1));
  const y0 = Math.max(0, Math.floor(cy - radius - 1));
  const y1 = Math.min(size - 1, Math.ceil(cy + radius + 1));
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const dx = x + 0.5 - cx;
      const dy = y + 0.5 - cy;
      const d2 = dx * dx + dy * dy;
      if (d2 > r2) continue;
      const t = 1 - Math.sqrt(d2) / radius;
      const fall = t * t * (3 - 2 * t);
      const i = (y * size + x) * 4;
      const srcA = a * fall;
      const dstA = rgba[i + 3] / 255;
      const outA = srcA + dstA * (1 - srcA);
      if (outA <= 0) continue;
      const mix = (cSrc, cDst) => (
        ((cSrc * srcA) + (cDst / 255) * dstA * (1 - srcA)) / outA
      ) * 255;
      rgba[i] = mix(r, rgba[i]);
      rgba[i + 1] = mix(g, rgba[i + 1]);
      rgba[i + 2] = mix(b, rgba[i + 2]);
      rgba[i + 3] = outA * 255;
    }
  }
}

function bakeIcon() {
  const rgba = Buffer.alloc(SIZE * SIZE * 4);
  // Dark tile background with slight vignette so it reads on the Content Browser.
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const nx = (x / (SIZE - 1)) * 2 - 1;
      const ny = (y / (SIZE - 1)) * 2 - 1;
      const v = Math.min(1, Math.hypot(nx, ny));
      const shade = 18 + Math.round((1 - v) * 22);
      const i = (y * SIZE + x) * 4;
      rgba[i] = shade;
      rgba[i + 1] = shade + 2;
      rgba[i + 2] = shade + 8;
      rgba[i + 3] = 255;
    }
  }

  // Rising warm sparks (matches IconParticles silhouette).
  const sparks = [
    { x: 0.50, y: 0.22, r: 10, c: [255, 244, 200], a: 1 },
    { x: 0.32, y: 0.42, r: 7.5, c: [255, 180, 70], a: 0.95 },
    { x: 0.70, y: 0.40, r: 8.5, c: [255, 140, 40], a: 0.95 },
    { x: 0.40, y: 0.68, r: 6.5, c: [255, 100, 30], a: 0.9 },
    { x: 0.64, y: 0.66, r: 7, c: [255, 160, 60], a: 0.9 },
    { x: 0.52, y: 0.50, r: 5, c: [255, 230, 160], a: 0.85 },
    { x: 0.22, y: 0.58, r: 4.5, c: [255, 120, 50], a: 0.75 },
    { x: 0.78, y: 0.55, r: 4.8, c: [255, 200, 90], a: 0.75 },
    { x: 0.48, y: 0.78, r: 4, c: [200, 80, 30], a: 0.65 },
  ];
  for (const s of sparks) {
    paintSoftDisc(
      rgba,
      SIZE,
      s.x * SIZE,
      s.y * SIZE,
      s.r,
      s.c[0],
      s.c[1],
      s.c[2],
      s.a,
    );
  }
  // Soft upward glow
  paintSoftDisc(rgba, SIZE, SIZE * 0.5, SIZE * 0.55, 42, 255, 120, 40, 0.22);
  paintSoftDisc(rgba, SIZE, SIZE * 0.5, SIZE * 0.38, 28, 255, 200, 120, 0.18);

  writePng(OUT, SIZE, rgba);
  return fs.statSync(OUT).size;
}

function upsertRegistry(bytes) {
  const reg = JSON.parse(fs.readFileSync(REGISTRY_PATH, 'utf8'));
  if (!Array.isArray(reg.assets)) reg.assets = [];
  if (!Array.isArray(reg.folders)) reg.folders = [];
  if (!reg.folders.includes(FOLDER)) reg.folders.push(FOLDER);

  const now = Date.now();
  const entry = {
    id: ID,
    kind: 'texture',
    name: 'Particle System Icon',
    folder: FOLDER,
    path: `${FOLDER}/${FILE}`,
    originalName: FILE,
    tags: ['icon', 'particle', 'ui', 'engine', 'cc0'],
    meta: {
      format: 'png',
      width: SIZE,
      height: SIZE,
      bytes,
      license: 'CC0 procedural BloodBound particle icon',
      role: 'particleSystemIcon',
    },
    createdAt: now,
    updatedAt: now,
  };

  const idx = reg.assets.findIndex((a) => a.id === ID);
  if (idx >= 0) {
    entry.createdAt = reg.assets[idx].createdAt || now;
    reg.assets[idx] = entry;
  } else {
    reg.assets.push(entry);
  }
  fs.writeFileSync(REGISTRY_PATH, `${JSON.stringify(reg, null, 2)}\n`, 'utf8');
}

const bytes = bakeIcon();
upsertRegistry(bytes);
console.log('wrote', `${FOLDER}/${FILE}`, bytes, 'bytes');
