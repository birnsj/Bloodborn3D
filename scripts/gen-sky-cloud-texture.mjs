/**
 * Build a tileable alpha cloud PNG for the Skybox cloud sphere.
 * No paid generation. Safe to re-run.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateSync } from 'node:zlib';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'public', 'assets', 'Engine Content', 'Textures', 'tex_sky_clouds.png');
const WIDTH = 1024;
const HEIGHT = 512;

function fade(t) {
  return t * t * (3 - 2 * t);
}

function hash(ix, iy) {
  const n = Math.sin(ix * 127.1 + iy * 311.7) * 43758.5453;
  return n - Math.floor(n);
}

function valueNoise(x, y, periodX, periodY) {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = fade(x - x0);
  const fy = fade(y - y0);
  const x1 = (x0 + 1) % periodX;
  const y1 = (y0 + 1) % periodY;
  const xa = ((x0 % periodX) + periodX) % periodX;
  const ya = ((y0 % periodY) + periodY) % periodY;
  const v00 = hash(xa, ya);
  const v10 = hash(x1, ya);
  const v01 = hash(xa, y1);
  const v11 = hash(x1, y1);
  return (v00 * (1 - fx) + v10 * fx) * (1 - fy) + (v01 * (1 - fx) + v11 * fx) * fy;
}

function fbm(x, y) {
  let sum = 0;
  let amp = 0.5;
  let freq = 1;
  let norm = 0;
  for (let i = 0; i < 5; i += 1) {
    const periodX = 8 * freq;
    const periodY = 4 * freq;
    sum += amp * valueNoise(x * freq, y * freq, periodX, periodY);
    norm += amp;
    amp *= 0.5;
    freq *= 2;
  }
  return sum / norm;
}

function cloudRgba() {
  const rgba = Buffer.alloc(WIDTH * HEIGHT * 4);
  for (let y = 0; y < HEIGHT; y += 1) {
    for (let x = 0; x < WIDTH; x += 1) {
      const u = (x / WIDTH) * 8;
      const v = (y / HEIGHT) * 4;
      const n = fbm(u, v);
      const band = 1 - Math.abs((y / HEIGHT) - 0.42) * 1.35;
      const density = Math.max(0, (n - 0.46) * 3.6) * Math.max(0.2, band);
      const alpha = Math.min(1, density);
      const shade = 0.82 + n * 0.18;
      const o = (y * WIDTH + x) * 4;
      rgba[o] = Math.round(255 * shade);
      rgba[o + 1] = Math.round(255 * shade);
      rgba[o + 2] = Math.round(255 * Math.min(1, shade + 0.02));
      rgba[o + 3] = Math.round(255 * alpha);
    }
  }
  return rgba;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) {
    c ^= buf[i];
    for (let k = 0; k < 8; k += 1) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])));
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

const png = encodePng(WIDTH, HEIGHT, cloudRgba());
fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, png);
console.log(`Wrote ${OUT} (${png.length} bytes)`);
