/**
 * CPU orthographic point-cloud comparison of Meshy vs Tripo character GLBs.
 * Writes SVGs under docs/screenshots/tripo-meshy-facing/ (no paid generation).
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  computeGlbAabbMeters,
  parseGlbChunks,
} from '../src/dev/mesh/glbPivot.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function readVerts(json, bin) {
  const out = [];
  for (const mesh of json.meshes || []) {
    for (const prim of mesh.primitives || []) {
      const idx = prim.attributes?.POSITION;
      if (idx == null) continue;
      const acc = json.accessors[idx];
      const view = json.bufferViews[acc.bufferView];
      if (acc.componentType !== 5126) continue;
      const base = (view.byteOffset || 0) + (acc.byteOffset || 0);
      const stride = view.byteStride || 12;
      for (let i = 0; i < acc.count; i += 1) {
        const o = base + i * stride;
        out.push([bin.readFloatLE(o), bin.readFloatLE(o + 4), bin.readFloatLE(o + 8)]);
      }
    }
  }
  return out;
}

function mat4FromTRS(t, r, s) {
  t = t || [0, 0, 0];
  r = r || [0, 0, 0, 1];
  s = s || [1, 1, 1];
  const x = r[0];
  const y = r[1];
  const z = r[2];
  const w = r[3];
  const x2 = x + x;
  const y2 = y + y;
  const z2 = z + z;
  const xx = x * x2;
  const xy = x * y2;
  const xz = x * z2;
  const yy = y * y2;
  const yz = y * z2;
  const zz = z * z2;
  const wx = w * x2;
  const wy = w * y2;
  const wz = w * z2;
  return [
    (1 - (yy + zz)) * s[0], (xy + wz) * s[0], (xz - wy) * s[0], 0,
    (xy - wz) * s[1], (1 - (xx + zz)) * s[1], (yz + wx) * s[1], 0,
    (xz + wy) * s[2], (yz - wx) * s[2], (1 - (xx + yy)) * s[2], 0,
    t[0], t[1], t[2], 1,
  ];
}

function mul(a, b) {
  const o = new Array(16);
  for (let c = 0; c < 4; c += 1) {
    for (let r = 0; r < 4; r += 1) {
      o[c * 4 + r] = a[r] * b[c * 4]
        + a[4 + r] * b[c * 4 + 1]
        + a[8 + r] * b[c * 4 + 2]
        + a[12 + r] * b[c * 4 + 3];
    }
  }
  return o;
}

function xform(m, v) {
  const x = v[0];
  const y = v[1];
  const z = v[2];
  return [
    m[0] * x + m[4] * y + m[8] * z + m[12],
    m[1] * x + m[5] * y + m[9] * z + m[13],
    m[2] * x + m[6] * y + m[10] * z + m[14],
  ];
}

function worldMats(json) {
  const parent = new Map();
  for (let i = 0; i < json.nodes.length; i += 1) {
    for (const c of json.nodes[i].children || []) parent.set(c, i);
  }
  const cache = new Map();
  function world(i) {
    if (cache.has(i)) return cache.get(i);
    const n = json.nodes[i];
    let local;
    if (Array.isArray(n.matrix) && n.matrix.length === 16) local = n.matrix.map(Number);
    else local = mat4FromTRS(n.translation, n.rotation, n.scale);
    const p = parent.get(i);
    const w = p == null ? local : mul(world(p), local);
    cache.set(i, w);
    return w;
  }
  for (let i = 0; i < json.nodes.length; i += 1) world(i);
  return cache;
}

function sampleWorldPoints(buf, maxN = 4000) {
  const { json, bin } = parseGlbChunks(buf);
  const worlds = worldMats(json);
  const pts = [];
  for (let i = 0; i < json.nodes.length; i += 1) {
    const n = json.nodes[i];
    if (n.mesh == null) continue;
    const mesh = json.meshes[n.mesh];
    const W = worlds.get(i);
    for (const prim of mesh.primitives || []) {
      const idx = prim.attributes?.POSITION;
      if (idx == null) continue;
      const acc = json.accessors[idx];
      const view = json.bufferViews[acc.bufferView];
      if (acc.componentType !== 5126) continue;
      const base = (view.byteOffset || 0) + (acc.byteOffset || 0);
      const stride = view.byteStride || 12;
      const step = Math.max(1, Math.floor(acc.count / 800));
      for (let vi = 0; vi < acc.count; vi += step) {
        const o = base + vi * stride;
        const v = [bin.readFloatLE(o), bin.readFloatLE(o + 4), bin.readFloatLE(o + 8)];
        pts.push(W ? xform(W, v) : v);
        if (pts.length >= maxN) return pts;
      }
    }
  }
  if (!pts.length) {
    const verts = readVerts(json, bin);
    const scene = json.scenes[json.scene ?? 0];
    const root = json.nodes[scene.nodes[0]];
    let W = null;
    if (root) {
      if (Array.isArray(root.matrix)) W = root.matrix.map(Number);
      else W = mat4FromTRS(root.translation, root.rotation, root.scale);
    }
    const step = Math.max(1, Math.floor(verts.length / 2000));
    for (let i = 0; i < verts.length; i += step) {
      pts.push(W ? xform(W, verts[i]) : verts[i]);
    }
  }
  return pts;
}

function svgOrtho(pts, mode, size = 240, label = '') {
  const pick = (p) => (mode === 'front' ? [p[0], p[1]] : mode === 'side' ? [p[2], p[1]] : [p[0], p[2]]);
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  const proj = pts.map((p) => {
    const q = pick(p);
    minX = Math.min(minX, q[0]);
    minY = Math.min(minY, q[1]);
    maxX = Math.max(maxX, q[0]);
    maxY = Math.max(maxY, q[1]);
    return q;
  });
  const pad = 8;
  const w = maxX - minX || 1;
  const h = maxY - minY || 1;
  const scale = Math.min((size - 2 * pad) / w, (size - 2 * pad) / h);
  const toSx = (x) => pad + (x - minX) * scale;
  const flipY = mode !== 'top';
  const toSy = (y) => (flipY ? size - (pad + (y - minY) * scale) : pad + (y - minY) * scale);
  let circles = '';
  for (const [x, y] of proj) {
    circles += `<circle cx="${toSx(x).toFixed(1)}" cy="${toSy(y).toFixed(1)}" r="0.8" fill="#1f6feb"/>`;
  }
  const ox = toSx(0);
  const oy = flipY ? size - (pad + (0 - minY) * scale) : pad + (0 - minY) * scale;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size + 22}" viewBox="0 0 ${size} ${size + 22}">`
    + `<rect width="100%" height="100%" fill="#0d1117"/>`
    + `<rect x="0" y="0" width="${size}" height="${size}" fill="#161b22" stroke="#30363d"/>`
    + `<line x1="${ox}" y1="0" x2="${ox}" y2="${size}" stroke="#f8514966" stroke-width="1"/>`
    + `<line x1="0" y1="${oy}" x2="${size}" y2="${oy}" stroke="#3fb95066" stroke-width="1"/>`
    + circles
    + `<text x="8" y="${size + 16}" fill="#c9d1d9" font-size="11" font-family="Segoe UI,sans-serif">${label}</text>`
    + `</svg>`;
}

const assets = [
  ['meshy', 'public/assets/Project Content/Characters/Models/mesh_c34066cb0284.glb'],
  ['tripo-seed', 'public/assets/Project Content/Meshes/AI Assets/Tripo Model/mesh_ea991b1482f2.glb'],
  ['tripo-rig', 'public/assets/Project Content/Meshes/AI Assets/Tripo-Rig/mesh_adb37a5ca4b7.glb'],
];

const outDir = path.join(ROOT, 'docs/screenshots/tripo-meshy-facing');
fs.mkdirSync(outDir, { recursive: true });

let index = `<!DOCTYPE html><meta charset="utf-8"><title>Meshy vs Tripo facing</title>
<style>
body{font:14px Segoe UI,sans-serif;background:#0d1117;color:#c9d1d9;padding:24px}
h1{font-size:18px}table{border-collapse:collapse}
td{padding:8px;vertical-align:top}th{text-align:left;padding:8px;color:#8b949e}
</style>
<h1>Meshy vs Tripo character facing (front / side / top)</h1>
<p>CPU orthographic point clouds from GLB mesh nodes. Red = vertical axis through origin,
green = ground / depth axis. Meshy is the reference (+Z front → wider X footprint).</p>
<table><tr><th>Asset</th><th>Front (X/Y)</th><th>Side (Z/Y)</th><th>Top (X/Z)</th></tr>`;

for (const [name, rel] of assets) {
  const buf = fs.readFileSync(path.join(ROOT, rel));
  const aabb = computeGlbAabbMeters(buf);
  const pts = sampleWorldPoints(buf);
  const wider = aabb.size.x >= aabb.size.z ? 'X' : 'Z';
  console.log(name, 'pts', pts.length, 'h', aabb.size.y.toFixed(3), 'wider', wider);
  for (const mode of ['front', 'side', 'top']) {
    const svg = svgOrtho(
      pts,
      mode,
      240,
      `${name} ${mode} | h=${aabb.size.y.toFixed(2)}m wider=${wider}`,
    );
    fs.writeFileSync(path.join(outDir, `${name}-${mode}.svg`), svg);
  }
  index += `<tr><td><b>${name}</b><br>h=${aabb.size.y.toFixed(3)}<br>wider ${wider}</td>`
    + `<td><img src="${name}-front.svg" alt="${name} front"></td>`
    + `<td><img src="${name}-side.svg" alt="${name} side"></td>`
    + `<td><img src="${name}-top.svg" alt="${name} top"></td></tr>`;
}

index += '</table>';
fs.writeFileSync(path.join(outDir, 'index.html'), index);
console.log('Wrote', outDir);
