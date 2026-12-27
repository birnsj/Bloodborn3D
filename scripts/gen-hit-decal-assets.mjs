/**
 * Engine hit-decal textures and materials.
 * Writes transparent bullet-hole PNGs plus matching decal materials.
 * Safe to re-run.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { encodePng } from './lib/png.mjs';
import { createMaterialDefinition } from '../src/materials/MaterialDefinition.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TEX_DIR = path.join(ROOT, 'public', 'assets', 'Engine Content', 'Textures', 'HitDecal');
const MAT_DIR = path.join(ROOT, 'public', 'assets', 'Engine Content', 'Materials', 'HitDecal');
const REGISTRY = path.join(ROOT, 'public', 'assets', 'registry.json');
const SIZE = 256;

const VARIANTS = [
  { n: '01', name: 'Bullet Hit 01', seed: 11, hole: 0.16, cracks: 7, chip: 0.42 },
  { n: '02', name: 'Bullet Hit 02', seed: 29, hole: 0.13, cracks: 5, chip: 0.5 },
  { n: '03', name: 'Bullet Hit 03', seed: 47, hole: 0.18, cracks: 9, chip: 0.38 },
  { n: '04', name: 'Bullet Hit 04', seed: 73, hole: 0.14, cracks: 6, chip: 0.46 },
];

function hash(n) {
  const x = Math.sin(n * 127.1) * 43758.5453;
  return x - Math.floor(x);
}

function clamp01(v) {
  return Math.max(0, Math.min(1, v));
}

/** Shortest separation in radians. Crack angles are stored in [0, 2π] while atan2 returns [-π, π]. */
function angleDelta(a, b) {
  let d = Math.abs(a - b) % (Math.PI * 2);
  if (d > Math.PI) d = Math.PI * 2 - d;
  return d;
}

function drawHole(variant) {
  const rgba = Buffer.alloc(SIZE * SIZE * 4);
  const cx = SIZE * 0.5;
  const cy = SIZE * 0.5;
  const crackAngles = [];
  for (let i = 0; i < variant.cracks; i += 1) {
    crackAngles.push(hash(variant.seed + i * 17) * Math.PI * 2);
  }

  for (let y = 0; y < SIZE; y += 1) {
    for (let x = 0; x < SIZE; x += 1) {
      const dx = (x + 0.5 - cx) / (SIZE * 0.5);
      const dy = (y + 0.5 - cy) / (SIZE * 0.5);
      const r = Math.hypot(dx, dy);
      const ang = Math.atan2(dy, dx);
      const n = hash(variant.seed + x * 13.1 + y * 7.7);
      const n2 = hash(variant.seed * 3 + x * 3.3 + y * 9.1);

      const holeEdge = variant.hole * (0.86 + n * 0.28);
      const chipEdge = (variant.chip * 0.72) * (0.78 + n2 * 0.38);
      let alpha = 0;
      let shade = 0.2;

      if (r < holeEdge) {
        alpha = 1;
        shade = 0.025 + n * 0.03;
      } else if (r < chipEdge) {
        const t = (r - holeEdge) / Math.max(0.001, chipEdge - holeEdge);
        alpha = t < 0.72 || n > 0.38 ? 1 : 0;
        shade = 0.18 + t * 0.22 + n * 0.12;
      } else if (r < chipEdge + 0.16 && n2 > 0.78) {
        alpha = 0.55 + n * 0.3;
        shade = 0.3 + n * 0.1;
      }

      for (const crack of crackAngles) {
        const dAng = angleDelta(ang, crack);
        const width = 0.012 + hash(crack * 40 + variant.seed) * 0.012;
        const reach = 0.42 + hash(crack * 19 + variant.seed) * 0.28;
        if (dAng < width && r > holeEdge * 0.75 && r < reach) {
          alpha = 1;
          shade = 0.07 + n * 0.05;
        }
      }

      const i = (y * SIZE + x) * 4;
      const a = clamp01(alpha);
      // Empty pixels stay fully clear. A dark RGB here reads as a stain once the decal is filtered.
      const c = a <= 0 ? 0 : Math.round(clamp01(shade) * 255);
      rgba[i] = c;
      rgba[i + 1] = a <= 0 ? 0 : Math.round(c * 0.92);
      rgba[i + 2] = a <= 0 ? 0 : Math.round(c * 0.82);
      rgba[i + 3] = Math.round(a * 255);
    }
  }
  return rgba;
}

function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
}

function writeJson(file, value) {
  fs.writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`);
}

ensureDir(TEX_DIR);
ensureDir(MAT_DIR);

const now = Date.now();
const written = [];

for (const variant of VARIANTS) {
  const texId = `tex_hitdecal_bullet_${variant.n}`;
  const matId = `mat_hitdecal_bullet_${variant.n}`;
  const png = encodePng(SIZE, SIZE, drawHole(variant));
  const texPath = path.join(TEX_DIR, `${texId}.png`);
  fs.writeFileSync(texPath, png);

  const material = createMaterialDefinition({
    id: matId,
    name: variant.name,
    baseColor: '#ffffff',
    baseColorMapId: texId,
    roughness: 0.92,
    metalness: 0,
    transparent: true,
    opacity: 1,
    alphaTest: 0.12,
    depthWrite: false,
    side: 'double',
    createdAt: now,
    updatedAt: now,
  });
  writeJson(path.join(MAT_DIR, `${matId}.json`), material);
  written.push({
    texId,
    matId,
    name: variant.name,
    bytes: png.length,
  });
}

const registry = JSON.parse(fs.readFileSync(REGISTRY, 'utf8'));
const folders = new Set(registry.folders || []);
folders.add('Engine Content/Textures/HitDecal');
folders.add('Engine Content/Materials/HitDecal');
registry.folders = [...folders];

const byId = new Map((registry.assets || []).map((asset) => [asset.id, asset]));
for (const item of written) {
  byId.set(item.texId, {
    id: item.texId,
    kind: 'texture',
    name: item.name,
    folder: 'Engine Content/Textures/HitDecal',
    path: `Engine Content/Textures/HitDecal/${item.texId}.png`,
    originalName: `${item.texId}.png`,
    tags: ['engine', 'hitdecal', 'bullet'],
    meta: {
      format: 'png',
      bytes: item.bytes,
      width: SIZE,
      height: SIZE,
      hasAlpha: true,
    },
    createdAt: now,
    updatedAt: now,
  });
  byId.set(item.matId, {
    id: item.matId,
    kind: 'material',
    name: item.name,
    folder: 'Engine Content/Materials/HitDecal',
    path: `Engine Content/Materials/HitDecal/${item.matId}.json`,
    originalName: `${item.matId}.json`,
    tags: ['engine', 'hitdecal', 'bullet'],
    meta: {
      baseColor: '#ffffff',
      roughness: 0.92,
      metalness: 0,
      shadingModel: 'standard',
      hasBaseMap: true,
      hasNormalMap: false,
      hasRoughnessMap: false,
    },
    createdAt: now,
    updatedAt: now,
  });
}
registry.assets = [...byId.values()];
fs.writeFileSync(REGISTRY, `${JSON.stringify(registry, null, 2)}\n`);
console.log(`Wrote ${written.length} hit-decal textures and materials.`);
