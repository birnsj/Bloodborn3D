/**
 * Rebake a glTF/GLB so the mesh AABB sits with bottom-center at the origin.
 * Optionally uniform-scales upright Meshy character exports to a human target height.
 * Patches scene-root node transforms only — binary chunks (geometry + textures) stay intact.
 * Skinned meshes get a wrapper parent scale (never mutate Armature scale — that breaks IBMs).
 */

const GLB_MAGIC = 0x46546c67; // 'glTF'
const CHUNK_JSON = 0x4e4f534a; // 'JSON'
const CHUNK_BIN = 0x004e4942; // 'BIN\0'
const EPS = 1e-6;

/** Default standing height for Meshy character imports (meters). */
export const MESHY_HUMAN_HEIGHT_METERS = 1.75;

/** Scene-root wrapper inserted by {@link applyImportUniformScale} for skinned imports. */
export const BB_IMPORT_SCALE_NAME = 'bbImportScale';

const COMPONENT_BYTES = {
  5120: 1, // BYTE
  5121: 1, // UNSIGNED_BYTE
  5122: 2, // SHORT
  5123: 2, // UNSIGNED_SHORT
  5125: 4, // UNSIGNED_INT
  5126: 4, // FLOAT
};

const TYPE_COMPONENTS = {
  SCALAR: 1,
  VEC2: 2,
  VEC3: 3,
  VEC4: 4,
  MAT2: 4,
  MAT3: 9,
  MAT4: 16,
};

function toBuffer(input) {
  if (Buffer.isBuffer(input)) return input;
  if (input instanceof ArrayBuffer) return Buffer.from(input);
  if (ArrayBuffer.isView(input)) {
    return Buffer.from(input.buffer, input.byteOffset, input.byteLength);
  }
  throw new Error('Expected Buffer or ArrayBuffer');
}

function pad4(n) {
  return (n + 3) & ~3;
}

/** @returns {{ json: object, bin: Buffer }} */
export function parseGlbChunks(input) {
  const buf = toBuffer(input);
  if (buf.length < 12) throw new Error('GLB too small');
  if (buf.readUInt32LE(0) !== GLB_MAGIC) throw new Error('Not a GLB (bad magic)');
  const version = buf.readUInt32LE(4);
  if (version !== 2) throw new Error(`Unsupported GLB version ${version}`);

  let offset = 12;
  let json = null;
  let bin = Buffer.alloc(0);

  while (offset + 8 <= buf.length) {
    const chunkLength = buf.readUInt32LE(offset);
    const chunkType = buf.readUInt32LE(offset + 4);
    offset += 8;
    const chunkData = buf.subarray(offset, offset + chunkLength);
    offset += chunkLength;
    if (chunkType === CHUNK_JSON) {
      const text = chunkData.toString('utf8').replace(/\0+$/, '');
      json = JSON.parse(text);
    } else if (chunkType === CHUNK_BIN) {
      bin = Buffer.from(chunkData);
    }
  }
  if (!json) throw new Error('GLB missing JSON chunk');
  return { json, bin };
}

/** @returns {Buffer} */
export function packGlb(json, bin = Buffer.alloc(0)) {
  const binBuf = toBuffer(bin);
  let jsonStr = JSON.stringify(json);
  const jsonPad = pad4(Buffer.byteLength(jsonStr, 'utf8')) - Buffer.byteLength(jsonStr, 'utf8');
  if (jsonPad) jsonStr += ' '.repeat(jsonPad);
  const jsonBuf = Buffer.from(jsonStr, 'utf8');

  const binPad = pad4(binBuf.length) - binBuf.length;
  const binPadded = binPad ? Buffer.concat([binBuf, Buffer.alloc(binPad)]) : binBuf;

  const total = 12 + 8 + jsonBuf.length + 8 + binPadded.length;
  const out = Buffer.alloc(total);
  out.writeUInt32LE(GLB_MAGIC, 0);
  out.writeUInt32LE(2, 4);
  out.writeUInt32LE(total, 8);

  let o = 12;
  out.writeUInt32LE(jsonBuf.length, o);
  out.writeUInt32LE(CHUNK_JSON, o + 4);
  jsonBuf.copy(out, o + 8);
  o += 8 + jsonBuf.length;

  out.writeUInt32LE(binPadded.length, o);
  out.writeUInt32LE(CHUNK_BIN, o + 4);
  binPadded.copy(out, o + 8);
  return out;
}

function mat4Multiply(a, b) {
  const out = new Array(16);
  for (let col = 0; col < 4; col += 1) {
    for (let row = 0; row < 4; row += 1) {
      out[col * 4 + row] =
        a[row] * b[col * 4]
        + a[4 + row] * b[col * 4 + 1]
        + a[8 + row] * b[col * 4 + 2]
        + a[12 + row] * b[col * 4 + 3];
    }
  }
  return out;
}

function mat4FromNode(node) {
  if (Array.isArray(node.matrix) && node.matrix.length === 16) {
    return node.matrix.map(Number);
  }
  const t = node.translation || [0, 0, 0];
  const r = node.rotation || [0, 0, 0, 1]; // xyzw
  const s = node.scale || [1, 1, 1];
  const [qx, qy, qz, qw] = r.map(Number);
  const [sx, sy, sz] = s.map(Number);

  const x2 = qx + qx;
  const y2 = qy + qy;
  const z2 = qz + qz;
  const xx = qx * x2;
  const yy = qy * y2;
  const zz = qz * z2;
  const xy = qx * y2;
  const xz = qx * z2;
  const yz = qy * z2;
  const wx = qw * x2;
  const wy = qw * y2;
  const wz = qw * z2;

  return [
    (1 - (yy + zz)) * sx, (xy + wz) * sx, (xz - wy) * sx, 0,
    (xy - wz) * sy, (1 - (xx + zz)) * sy, (yz + wx) * sy, 0,
    (xz + wy) * sz, (yz - wx) * sz, (1 - (xx + yy)) * sz, 0,
    Number(t[0]) || 0, Number(t[1]) || 0, Number(t[2]) || 0, 1,
  ];
}

function transformPoint(m, x, y, z, out) {
  out[0] = m[0] * x + m[4] * y + m[8] * z + m[12];
  out[1] = m[1] * x + m[5] * y + m[9] * z + m[13];
  out[2] = m[2] * x + m[6] * y + m[10] * z + m[14];
}

function readAccessorComponent(view, componentType, normalized, index) {
  let v;
  switch (componentType) {
    case 5120: v = view.readInt8(index); break;
    case 5121: v = view.readUInt8(index); break;
    case 5122: v = view.readInt16LE(index); break;
    case 5123: v = view.readUInt16LE(index); break;
    case 5125: v = view.readUInt32LE(index); break;
    case 5126: return view.readFloatLE(index);
    default: throw new Error(`Unsupported accessor componentType ${componentType}`);
  }
  if (!normalized) return v;
  if (componentType === 5120) return Math.max(v / 127, -1);
  if (componentType === 5121) return v / 255;
  if (componentType === 5122) return Math.max(v / 32767, -1);
  if (componentType === 5123) return v / 65535;
  return v;
}

function getAccessorBytes(json, bin, accessorIndex) {
  const accessor = json.accessors?.[accessorIndex];
  if (!accessor) return null;
  const bufferView = json.bufferViews?.[accessor.bufferView];
  if (!bufferView) return null;
  const byteOffset = (bufferView.byteOffset || 0) + (accessor.byteOffset || 0);
  const comps = TYPE_COMPONENTS[accessor.type] || 1;
  const compBytes = COMPONENT_BYTES[accessor.componentType];
  if (!compBytes) return null;
  const stride = bufferView.byteStride || comps * compBytes;
  return {
    accessor,
    comps,
    compBytes,
    stride,
    byteOffset,
    count: accessor.count | 0,
    componentType: accessor.componentType,
    normalized: !!accessor.normalized,
  };
}

function expandBoxWithAccessor(box, json, bin, accessorIndex, world) {
  const info = getAccessorBytes(json, bin, accessorIndex);
  if (!info || info.comps < 3) return;
  // Prefer accessor min/max when present (common for POSITION) — transform 8 corners.
  const { accessor } = info;
  if (
    Array.isArray(accessor.min) && accessor.min.length >= 3
    && Array.isArray(accessor.max) && accessor.max.length >= 3
  ) {
    const [minX, minY, minZ] = accessor.min.map(Number);
    const [maxX, maxY, maxZ] = accessor.max.map(Number);
    const corners = [
      [minX, minY, minZ], [maxX, minY, minZ], [minX, maxY, minZ], [maxX, maxY, minZ],
      [minX, minY, maxZ], [maxX, minY, maxZ], [minX, maxY, maxZ], [maxX, maxY, maxZ],
    ];
    const p = [0, 0, 0];
    for (const c of corners) {
      transformPoint(world, c[0], c[1], c[2], p);
      if (p[0] < box.min[0]) box.min[0] = p[0];
      if (p[1] < box.min[1]) box.min[1] = p[1];
      if (p[2] < box.min[2]) box.min[2] = p[2];
      if (p[0] > box.max[0]) box.max[0] = p[0];
      if (p[1] > box.max[1]) box.max[1] = p[1];
      if (p[2] > box.max[2]) box.max[2] = p[2];
    }
    return;
  }

  const p = [0, 0, 0];
  for (let i = 0; i < info.count; i += 1) {
    const base = info.byteOffset + i * info.stride;
    const x = readAccessorComponent(bin, info.componentType, info.normalized, base);
    const y = readAccessorComponent(bin, info.componentType, info.normalized, base + info.compBytes);
    const z = readAccessorComponent(bin, info.componentType, info.normalized, base + info.compBytes * 2);
    transformPoint(world, x, y, z, p);
    if (p[0] < box.min[0]) box.min[0] = p[0];
    if (p[1] < box.min[1]) box.min[1] = p[1];
    if (p[2] < box.min[2]) box.min[2] = p[2];
    if (p[0] > box.max[0]) box.max[0] = p[0];
    if (p[1] > box.max[1]) box.max[1] = p[1];
    if (p[2] > box.max[2]) box.max[2] = p[2];
  }
}

function walkNodes(json, nodeIndex, parentWorld, visit) {
  const node = json.nodes?.[nodeIndex];
  if (!node) return;
  const local = mat4FromNode(node);
  const world = parentWorld ? mat4Multiply(parentWorld, local) : local;
  visit(nodeIndex, node, world);
  const children = node.children || [];
  for (const child of children) walkNodes(json, child, world, visit);
}

/** World-space AABB of all mesh POSITION attributes under default scene roots. */
export function computeGlbAabbMeters(input) {
  const { json, bin } = parseGlbChunks(input);
  const sceneIndex = json.scene ?? 0;
  const scene = json.scenes?.[sceneIndex];
  if (!scene?.nodes?.length) {
    return {
      min: { x: 0, y: 0, z: 0 },
      max: { x: 0, y: 0, z: 0 },
      center: { x: 0, y: 0, z: 0 },
      size: { x: 0, y: 0, z: 0 },
    };
  }

  const box = {
    min: [Infinity, Infinity, Infinity],
    max: [-Infinity, -Infinity, -Infinity],
  };

  for (const rootIndex of scene.nodes) {
    walkNodes(json, rootIndex, null, (_idx, node, world) => {
      if (node.mesh == null) return;
      const mesh = json.meshes?.[node.mesh];
      if (!mesh?.primitives) return;
      for (const prim of mesh.primitives) {
        const pos = prim.attributes?.POSITION;
        if (pos == null) continue;
        expandBoxWithAccessor(box, json, bin, pos, world);
      }
    });
  }

  if (!Number.isFinite(box.min[0])) {
    return {
      min: { x: 0, y: 0, z: 0 },
      max: { x: 0, y: 0, z: 0 },
      center: { x: 0, y: 0, z: 0 },
      size: { x: 0, y: 0, z: 0 },
    };
  }

  const min = { x: box.min[0], y: box.min[1], z: box.min[2] };
  const max = { x: box.max[0], y: box.max[1], z: box.max[2] };
  const center = {
    x: (min.x + max.x) * 0.5,
    y: (min.y + max.y) * 0.5,
    z: (min.z + max.z) * 0.5,
  };
  const size = {
    x: max.x - min.x,
    y: max.y - min.y,
    z: max.z - min.z,
  };
  return { min, max, center, size };
}

function addTranslationToNode(node, dx, dy, dz) {
  if (Array.isArray(node.matrix) && node.matrix.length === 16) {
    const m = node.matrix.map(Number);
    m[12] += dx;
    m[13] += dy;
    m[14] += dz;
    node.matrix = m;
    return;
  }
  const t = node.translation || [0, 0, 0];
  node.translation = [
    (Number(t[0]) || 0) + dx,
    (Number(t[1]) || 0) + dy,
    (Number(t[2]) || 0) + dz,
  ];
}

function multiplyUniformScaleOnNode(node, scale) {
  if (!(scale > 0) || Math.abs(scale - 1) < EPS) return;
  if (Array.isArray(node.matrix) && node.matrix.length === 16) {
    // Scale about the node origin: M' = S * M (column-major).
    const m = node.matrix.map(Number);
    for (let i = 0; i < 12; i += 1) m[i] *= scale;
    m[12] *= scale;
    m[13] *= scale;
    m[14] *= scale;
    node.matrix = m;
    return;
  }
  const s = node.scale || [1, 1, 1];
  node.scale = [
    (Number(s[0]) || 1) * scale,
    (Number(s[1]) || 1) * scale,
    (Number(s[2]) || 1) * scale,
  ];
  if (Array.isArray(node.translation)) {
    node.translation = node.translation.map((v) => (Number(v) || 0) * scale);
  }
}

function quatMultiplyXyZw(a, b) {
  const [ax, ay, az, aw] = a;
  const [bx, by, bz, bw] = b;
  return [
    aw * bx + ax * bw + ay * bz - az * by,
    aw * by - ax * bz + ay * bw + az * bx,
    aw * bz + ax * by - ay * bx + az * bw,
    aw * bw - ax * bx - ay * by - az * bz,
  ];
}

/** Yaw about +Y in parent space; also spins root translation in XZ. */
function multiplyYawOnNode(node, yawRadians) {
  if (!Number.isFinite(yawRadians) || Math.abs(yawRadians) < EPS) return;
  const half = yawRadians * 0.5;
  const yq = [0, Math.sin(half), 0, Math.cos(half)];
  if (Array.isArray(node.matrix) && node.matrix.length === 16) {
    const R = mat4FromNode({ rotation: yq });
    node.matrix = mat4Multiply(R, node.matrix.map(Number));
    return;
  }
  const r = node.rotation || [0, 0, 0, 1];
  node.rotation = quatMultiplyXyZw(yq, r.map(Number));
  if (Array.isArray(node.translation)) {
    const tx = Number(node.translation[0]) || 0;
    const ty = Number(node.translation[1]) || 0;
    const tz = Number(node.translation[2]) || 0;
    const c = Math.cos(yawRadians);
    const s = Math.sin(yawRadians);
    node.translation = [tx * c + tz * s, ty, -tx * s + tz * c];
  }
}

/**
 * Rotate scene-root nodes about +Y (radians). Used for Tripo facing-version
 * migration toward Meshy-style +Z (authoritative bake: −90° when needed).
 */
export function rebakeGlbYawY(input, yawRadians) {
  if (!Number.isFinite(yawRadians) || Math.abs(yawRadians) < EPS) {
    return { buffer: toBuffer(input), changed: false };
  }
  const { buffer, touched } = mapSceneRootNodes(input, (node) => {
    multiplyYawOnNode(node, yawRadians);
  });
  return { buffer, changed: touched };
}

function mapSceneRootNodes(input, mutateNode) {
  const buf = toBuffer(input);
  const { json, bin } = parseGlbChunks(buf);
  const sceneIndex = json.scene ?? 0;
  const scene = json.scenes?.[sceneIndex];
  if (!scene?.nodes?.length) {
    return { buffer: buf, touched: false };
  }
  if (!Array.isArray(json.nodes)) json.nodes = [];
  let touched = false;
  for (const rootIndex of scene.nodes) {
    const node = json.nodes[rootIndex];
    if (!node) continue;
    mutateNode(node);
    touched = true;
  }
  return { buffer: packGlb(json, bin), touched };
}

/**
 * Upright Meshy/Tripo character exports are often undersized (~0.5–1.4 m) or
 * oversized (Tripo auto_size / rig can ship ~3 m+). Skip tiny props, already
 * near-target meshes, and wide/flat objects.
 * `force: true` — known character/rig imports: scale up or down to target.
 */
export function shouldNormalizeMeshyHumanScale(
  aabb,
  targetHeightMeters = MESHY_HUMAN_HEIGHT_METERS,
  { force = false } = {},
) {
  const h = Number(aabb?.size?.y) || 0;
  if (!(h > 0)) return false;
  const target = Math.max(0.1, Number(targetHeightMeters) || MESHY_HUMAN_HEIGHT_METERS);
  const ratio = target / h;
  if (force) {
    // Degenerate only; otherwise rescale whenever meaningfully off target.
    if (h < 1e-4) return false;
    return ratio < 0.95 || ratio > 1.05;
  }
  // Non-force: only scale *up* mid-range upright figures (legacy Meshy path).
  if (h >= target * 0.95) return false;
  if (h < 0.4 || h > 2.2) return false;
  const footprint = Math.max(Number(aabb?.size?.x) || 0, Number(aabb?.size?.z) || 0);
  if (footprint > 0 && h < footprint * 1.15) return false;
  return true;
}

function applyUniformScaleToSceneRoots(input, scale) {
  if (!(scale > 0) || Math.abs(scale - 1) < EPS) {
    return toBuffer(input);
  }
  const { buffer } = mapSceneRootNodes(input, (node) => multiplyUniformScaleOnNode(node, scale));
  return buffer;
}

export function glbDocumentHasSkins(input) {
  const { json } = parseGlbChunks(input);
  return Array.isArray(json.skins) && json.skins.length > 0;
}

/**
 * Bind-pose mesh height from POSITION accessors (ignores node / Armature scale).
 * Meshy rigged GLBs store meter-scale positions with Armature scale 0.01 for cm bones;
 * file AABB then looks ~100× too small even though the skinned character is already ~1.7 m.
 */
export function getBindPoseMeshHeightMeters(input) {
  const { json } = parseGlbChunks(input);
  let height = 0;
  for (const mesh of json.meshes || []) {
    for (const prim of mesh.primitives || []) {
      const posIdx = prim.attributes?.POSITION;
      if (posIdx == null) continue;
      const acc = json.accessors?.[posIdx];
      if (!acc?.min || !acc?.max || acc.min.length < 2 || acc.max.length < 2) continue;
      const h = Number(acc.max[1]) - Number(acc.min[1]);
      if (Number.isFinite(h) && h > height) height = h;
    }
  }
  return height;
}

function nodeUniformScaleX(node) {
  const s = node?.scale;
  if (!Array.isArray(s) || s.length < 3) return null;
  const sx = Number(s[0]);
  const sy = Number(s[1]);
  const sz = Number(s[2]);
  if (![sx, sy, sz].every((v) => Number.isFinite(v) && v > 0)) return null;
  if (Math.abs(sx - sy) >= EPS || Math.abs(sx - sz) >= EPS) return null;
  return sx;
}

function nodeHasNonIdentityRotation(node) {
  const r = node?.rotation;
  if (!Array.isArray(r) || r.length < 4) return false;
  return Math.abs(Number(r[0]) || 0) >= EPS
    || Math.abs(Number(r[1]) || 0) >= EPS
    || Math.abs(Number(r[2]) || 0) >= EPS
    || Math.abs((Number(r[3]) || 0) - 1) >= EPS;
}

function nodeHasNonZeroTranslation(node) {
  const t = node?.translation;
  if (!Array.isArray(t) || t.length < 3) return false;
  return Math.abs(Number(t[0]) || 0) >= EPS
    || Math.abs(Number(t[1]) || 0) >= EPS
    || Math.abs(Number(t[2]) || 0) >= EPS;
}

/**
 * Peel a chain of *pure-scale* empty `bbImportScale` parents.
 * Stops before a wrapper that carries yaw/translation (facing bake lives there).
 * @returns {{ contentIndex: number, scale: number, depth: number }}
 */
export function peelBbImportScaleChain(json, rootIndex) {
  let idx = rootIndex;
  let scale = 1;
  let depth = 0;
  const guard = new Set();
  while (Number.isInteger(idx) && !guard.has(idx)) {
    guard.add(idx);
    const node = json.nodes?.[idx];
    if (!node || node.name !== BB_IMPORT_SCALE_NAME) break;
    if (node.mesh != null || node.skin != null || node.camera != null) break;
    if (Array.isArray(node.matrix) && node.matrix.length === 16) break;
    // Facing yaw is stored as rotation on the import wrapper — do not drop it.
    if (nodeHasNonIdentityRotation(node) || nodeHasNonZeroTranslation(node)) break;
    const sx = nodeUniformScaleX(node);
    if (sx == null) break;
    const children = node.children;
    if (!Array.isArray(children) || children.length !== 1) break;
    scale *= sx;
    idx = children[0];
    depth += 1;
  }
  return { contentIndex: idx, scale, depth };
}

/**
 * Flatten nested pure-scale `bbImportScale` roots. Folds into a remaining yawed
 * wrapper when present. Idempotent when there is nothing nested to remove.
 * @returns {{ buffer: Buffer, changed: boolean }}
 */
export function collapseBbImportScaleWrappers(input) {
  const buf = toBuffer(input);
  const { json, bin } = parseGlbChunks(buf);
  const sceneIndex = json.scene ?? 0;
  const scene = json.scenes?.[sceneIndex];
  if (!scene?.nodes?.length || !Array.isArray(json.nodes)) {
    return { buffer: buf, changed: false };
  }

  let changed = false;
  const newRoots = [];
  for (const rootIndex of scene.nodes) {
    const peeled = peelBbImportScaleChain(json, rootIndex);
    const stop = json.nodes[peeled.contentIndex];

    // Pure-scale parent(s) above a yawed (or otherwise non-pure) import wrapper:
    // fold the product into that wrapper and promote it to the scene root.
    if (
      peeled.depth >= 1
      && stop?.name === BB_IMPORT_SCALE_NAME
      && (nodeHasNonIdentityRotation(stop) || nodeHasNonZeroTranslation(stop) || nodeUniformScaleX(stop) != null)
    ) {
      const sx = nodeUniformScaleX(stop) ?? 1;
      const next = sx * peeled.scale;
      stop.scale = [next, next, next];
      newRoots.push(peeled.contentIndex);
      changed = true;
      continue;
    }

    if (peeled.depth < 2) {
      newRoots.push(rootIndex);
      continue;
    }

    changed = true;
    if (Math.abs(peeled.scale - 1) < EPS) {
      newRoots.push(peeled.contentIndex);
      continue;
    }
    const wrapper = {
      name: BB_IMPORT_SCALE_NAME,
      scale: [peeled.scale, peeled.scale, peeled.scale],
      children: [peeled.contentIndex],
    };
    newRoots.push(json.nodes.length);
    json.nodes.push(wrapper);
  }

  if (!changed) return { buffer: buf, changed: false };
  scene.nodes = newRoots;
  return { buffer: packGlb(json, bin), changed: true };
}

/**
 * Insert a uniform-scale parent above each scene root.
 * Preserves existing root scales (e.g. Meshy Armature 0.01) so skin IBMs stay valid.
 */
export function wrapSceneRootsWithUniformScale(input, scale) {
  if (!(scale > 0) || Math.abs(scale - 1) < EPS) {
    return toBuffer(input);
  }
  const buf = toBuffer(input);
  const { json, bin } = parseGlbChunks(buf);
  const sceneIndex = json.scene ?? 0;
  const scene = json.scenes?.[sceneIndex];
  if (!scene?.nodes?.length) return buf;
  if (!Array.isArray(json.nodes)) json.nodes = [];

  const newRoots = [];
  for (const rootIndex of scene.nodes) {
    const wrapper = {
      name: BB_IMPORT_SCALE_NAME,
      scale: [scale, scale, scale],
      children: [rootIndex],
    };
    newRoots.push(json.nodes.length);
    json.nodes.push(wrapper);
  }
  scene.nodes = newRoots;
  return packGlb(json, bin);
}

/**
 * Uniform scale without breaking skinned Meshy/Tripo rigs:
 * - Existing `bbImportScale` root → multiply its scale (idempotent re-normalize).
 * - Else skins → new wrapper parent; bare meshes → multiply scene-root scale.
 */
export function applyImportUniformScale(input, scale) {
  if (!(scale > 0) || Math.abs(scale - 1) < EPS) {
    return toBuffer(input);
  }
  if (!glbDocumentHasSkins(input)) {
    return applyUniformScaleToSceneRoots(input, scale);
  }

  const buf = toBuffer(input);
  const { json, bin } = parseGlbChunks(buf);
  const sceneIndex = json.scene ?? 0;
  const scene = json.scenes?.[sceneIndex];
  if (!scene?.nodes?.length || !Array.isArray(json.nodes)) {
    return wrapSceneRootsWithUniformScale(buf, scale);
  }

  let allWrapped = true;
  for (const rootIndex of scene.nodes) {
    const node = json.nodes[rootIndex];
    if (!node || node.name !== BB_IMPORT_SCALE_NAME || nodeUniformScaleX(node) == null) {
      allWrapped = false;
      break;
    }
  }
  if (!allWrapped) {
    return wrapSceneRootsWithUniformScale(buf, scale);
  }

  for (const rootIndex of scene.nodes) {
    const node = json.nodes[rootIndex];
    const sx = nodeUniformScaleX(node);
    const next = sx * scale;
    node.scale = [next, next, next];
  }
  return packGlb(json, bin);
}

/**
 * Translate scene-root nodes so AABB bottom-center lands at origin.
 * @returns {{ buffer: Buffer, changed: boolean, offset: {x,y,z}, boundingBoxMeters: object, boundingBoxCenterMeters: object }}
 */
export function rebakeGlbPivotToBottomCenter(input) {
  const buf = toBuffer(input);
  const before = computeGlbAabbMeters(buf);
  const offset = {
    x: -before.center.x,
    y: -before.min.y,
    z: -before.center.z,
  };

  const nearZero =
    Math.abs(offset.x) < EPS
    && Math.abs(offset.y) < EPS
    && Math.abs(offset.z) < EPS;

  if (nearZero) {
    return {
      buffer: buf,
      changed: false,
      offset,
      boundingBoxMeters: { ...before.size },
      boundingBoxCenterMeters: { ...before.center },
      pivot: 'bottom-center',
    };
  }

  const { json, bin } = parseGlbChunks(buf);
  const sceneIndex = json.scene ?? 0;
  const scene = json.scenes?.[sceneIndex];
  if (!scene?.nodes?.length) {
    return {
      buffer: buf,
      changed: false,
      offset: { x: 0, y: 0, z: 0 },
      boundingBoxMeters: { ...before.size },
      boundingBoxCenterMeters: { ...before.center },
      pivot: 'bottom-center',
    };
  }

  if (!Array.isArray(json.nodes)) json.nodes = [];
  for (const rootIndex of scene.nodes) {
    const node = json.nodes[rootIndex];
    if (node) addTranslationToNode(node, offset.x, offset.y, offset.z);
  }

  const out = packGlb(json, bin);
  const after = computeGlbAabbMeters(out);
  return {
    buffer: out,
    changed: true,
    offset,
    boundingBoxMeters: { ...after.size },
    boundingBoxCenterMeters: { ...after.center },
    pivot: 'bottom-center',
  };
}

/**
 * Meshy Import Model normalize: bottom-center pivot, then human-height scale when appropriate.
 * Scale is applied after pivot so feet stay on the origin.
 *
 * @returns {{
 *   buffer: Buffer,
 *   changed: boolean,
 *   pivot: string,
 *   offset: {x,y,z},
 *   scaleApplied: number,
 *   targetHeightMeters: number|null,
 *   sourceHeightMeters: number,
 *   boundingBoxMeters: object,
 *   boundingBoxCenterMeters: object,
 * }}
 */
export function normalizeMeshyImportGlb(input, {
  targetHeightMeters = MESHY_HUMAN_HEIGHT_METERS,
  applyHumanScale = true,
  forceHumanScale = false,
  /** Optional +Y yaw (radians) after pivot/scale (Tripo facing migrate → Meshy +Z). */
  yawRadians = 0,
} = {}) {
  // Collapse nested import wrappers before measuring height (re-import safety).
  const collapsed = collapseBbImportScaleWrappers(input);
  const pivoted = rebakeGlbPivotToBottomCenter(collapsed.buffer);
  let buffer = pivoted.buffer;
  let scaleApplied = 1;
  let yawApplied = 0;
  const aabbHeight = pivoted.boundingBoxMeters?.y || 0;
  const bindHeight = getBindPoseMeshHeightMeters(buffer);
  const skinned = glbDocumentHasSkins(buffer);
  // Meshy rig pattern: meter bind-pose under Armature scale ~0.01 → AABB ≈ bind/100.
  // Prefer bind-pose height so we do not wrap-scale an already-correct skinned character.
  const armatureShrinksBindPose = bindHeight >= 0.4
    && aabbHeight > 0
    && aabbHeight < bindHeight * 0.1;
  let sourceHeightMeters = (skinned && bindHeight >= 0.4) || armatureShrinksBindPose
    ? bindHeight
    : aabbHeight;
  // Forced character normalize: if the *world* AABB is taller than bind pose (Tripo
  // root scale / wrappers), use AABB so we still scale oversized previews down.
  if (forceHumanScale && !armatureShrinksBindPose && aabbHeight > sourceHeightMeters * 1.05) {
    sourceHeightMeters = aabbHeight;
  }

  if (applyHumanScale && shouldNormalizeMeshyHumanScale(
    { size: { x: pivoted.boundingBoxMeters?.x || 0, y: sourceHeightMeters, z: pivoted.boundingBoxMeters?.z || 0 } },
    targetHeightMeters,
    { force: forceHumanScale },
  )) {
    scaleApplied = targetHeightMeters / sourceHeightMeters;
    // Skinned: wrap parent scale. Bare multiply on Armature scale breaks IBMs
    // (Meshy ships Armature scale 0.01 with cm bone translations).
    buffer = applyImportUniformScale(buffer, scaleApplied);
    // Re-pivot after scale so feet stay on the origin.
    const again = rebakeGlbPivotToBottomCenter(buffer);
    buffer = again.buffer;
  }

  if (Number.isFinite(yawRadians) && Math.abs(yawRadians) >= EPS) {
    const yawed = rebakeGlbYawY(buffer, yawRadians);
    buffer = yawed.buffer;
    yawApplied = yawRadians;
    // Keep feet on the origin after the yaw spins any residual root translation.
    const again = rebakeGlbPivotToBottomCenter(buffer);
    buffer = again.buffer;
  }

  const after = computeGlbAabbMeters(buffer);
  return {
    buffer,
    changed: collapsed.changed
      || pivoted.changed
      || Math.abs(scaleApplied - 1) >= EPS
      || Math.abs(yawApplied) >= EPS,
    pivot: 'bottom-center',
    offset: pivoted.offset,
    scaleApplied,
    yawRadians: yawApplied,
    targetHeightMeters: Math.abs(scaleApplied - 1) >= EPS ? targetHeightMeters : null,
    sourceHeightMeters,
    boundingBoxMeters: { ...after.size },
    boundingBoxCenterMeters: { ...after.center },
  };
}

/** Build a tiny single-triangle GLB for tests (positions are VEC3 floats). */
export function buildTestTriangleGlb(positions, { translation = null, scale = null } = {}) {
  const posBuf = Buffer.alloc(positions.length * 4);
  for (let i = 0; i < positions.length; i += 1) {
    posBuf.writeFloatLE(positions[i], i * 4);
  }
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < positions.length; i += 3) {
    for (let c = 0; c < 3; c += 1) {
      const v = positions[i + c];
      if (v < min[c]) min[c] = v;
      if (v > max[c]) max[c] = v;
    }
  }
  const node = { mesh: 0 };
  if (translation) node.translation = translation;
  if (scale) node.scale = scale;
  const json = {
    asset: { version: '2.0' },
    scenes: [{ nodes: [0] }],
    scene: 0,
    nodes: [node],
    meshes: [{
      primitives: [{ attributes: { POSITION: 0 }, mode: 4 }],
    }],
    accessors: [{
      bufferView: 0,
      componentType: 5126,
      count: positions.length / 3,
      type: 'VEC3',
      max,
      min,
    }],
    bufferViews: [{ buffer: 0, byteOffset: 0, byteLength: posBuf.length }],
    buffers: [{ byteLength: posBuf.length }],
  };
  return packGlb(json, posBuf);
}
