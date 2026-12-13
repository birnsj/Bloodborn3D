/**
 * Render cost measurement helpers (Three.js adapter side, no React, no editor imports).
 *
 * Used by the render baseline runner (`src/dev/renderBaselineRunner.js`) and tests. Pure
 * functions take plain objects so they can be tested without a GL context; the GPU timer
 * is the only part that needs a real WebGL2 context and degrades to "unavailable".
 */
import * as THREE from 'three';

/* ----------------------------------------------------------------------- *
 * Frame-time statistics
 * ----------------------------------------------------------------------- */

/**
 * Median / p95 / average of a list of frame times (milliseconds).
 * Median and p95 are the reported figures; averages hide stalls.
 * @param {number[]} times
 */
export function summarizeSamples(times) {
  const clean = (times || []).filter((t) => Number.isFinite(t) && t >= 0);
  if (!clean.length) {
    return { samples: 0, medianMs: 0, p95Ms: 0, avgMs: 0, minMs: 0, maxMs: 0, medianFps: 0 };
  }
  const sorted = [...clean].sort((a, b) => a - b);
  const n = sorted.length;
  const medianMs = n % 2 ? sorted[(n - 1) / 2] : (sorted[n / 2 - 1] + sorted[n / 2]) / 2;
  const p95Ms = sorted[Math.min(n - 1, Math.floor(0.95 * n))];
  const avgMs = clean.reduce((a, b) => a + b, 0) / n;
  const round = (v) => +v.toFixed(3);
  return {
    samples: n,
    medianMs: round(medianMs),
    p95Ms: round(p95Ms),
    avgMs: round(avgMs),
    minMs: round(sorted[0]),
    maxMs: round(sorted[n - 1]),
    medianFps: medianMs > 0 ? +(1000 / medianMs).toFixed(1) : 0,
  };
}

/**
 * Median-of-runs summary: each run is a summarizeSamples() result. Reports the median of the
 * per-run medians and the worst p95, so one noisy run does not define the number.
 * @param {Array<ReturnType<typeof summarizeSamples>>} runs
 */
export function summarizeRuns(runs) {
  const usable = (runs || []).filter((r) => r && r.samples > 0);
  if (!usable.length) return { runs: 0, medianMs: 0, worstP95Ms: 0, medianFps: 0 };
  const medians = usable.map((r) => r.medianMs).sort((a, b) => a - b);
  const n = medians.length;
  const medianMs = n % 2 ? medians[(n - 1) / 2] : (medians[n / 2 - 1] + medians[n / 2]) / 2;
  return {
    runs: n,
    medianMs: +medianMs.toFixed(3),
    worstP95Ms: +Math.max(...usable.map((r) => r.p95Ms)).toFixed(3),
    medianFps: medianMs > 0 ? +(1000 / medianMs).toFixed(1) : 0,
  };
}

/* ----------------------------------------------------------------------- *
 * Render target memory estimate
 * ----------------------------------------------------------------------- */

const TYPE_BYTES = new Map([
  [THREE.UnsignedByteType, 1],
  [THREE.ByteType, 1],
  [THREE.ShortType, 2],
  [THREE.UnsignedShortType, 2],
  [THREE.HalfFloatType, 2],
  [THREE.IntType, 4],
  [THREE.UnsignedIntType, 4],
  [THREE.FloatType, 4],
  [THREE.UnsignedInt248Type, 4],
]);

const FORMAT_CHANNELS = new Map([
  [THREE.RGBAFormat, 4],
  [THREE.RGBFormat, 3],
  [THREE.RGFormat, 2],
  [THREE.RedFormat, 1],
  [THREE.AlphaFormat, 1],
  [THREE.LuminanceFormat, 1],
  [THREE.DepthFormat, 1],
  [THREE.DepthStencilFormat, 1],
]);

function textureBytes(texture, width, height, layers = 1) {
  if (!texture) return 0;
  const typeBytes = TYPE_BYTES.get(texture.type) ?? 1;
  const channels = FORMAT_CHANNELS.get(texture.format) ?? 4;
  const mip = texture.generateMipmaps ? 4 / 3 : 1;
  return Math.round(width * height * typeBytes * channels * mip * layers);
}

/**
 * Estimated GPU bytes for a render target (color attachments, depth texture, MSAA copy).
 * An estimate: drivers pad and compress, so use it to compare configurations, not to budget
 * to the byte.
 * @param {object|null} target WebGLRenderTarget | WebGLCubeRenderTarget
 */
export function estimateRenderTargetBytes(target) {
  if (!target) return 0;
  const width = Math.max(1, target.width || 0);
  const height = Math.max(1, target.height || 0);
  const layers = target.isWebGLCubeRenderTarget ? 6 : 1;
  const colors = Array.isArray(target.textures) && target.textures.length
    ? target.textures
    : [target.texture];
  let bytes = 0;
  for (const tex of colors) bytes += textureBytes(tex, width, height, layers);
  if (target.depthTexture) {
    bytes += textureBytes(target.depthTexture, width, height, 1);
  } else if (target.depthBuffer) {
    bytes += width * height * 4 * layers;
  }
  // MSAA allocates an additional multisampled renderbuffer per sample.
  const samples = Number(target.samples) || 0;
  if (samples > 1) bytes += textureBytes(colors[0], width, height, layers) * samples;
  return bytes;
}

/**
 * Sum and itemise a set of named render targets. Duplicates (same object) count once.
 * @param {Array<{ label: string, target: object|null }>} entries
 */
export function summarizeRenderTargets(entries) {
  const seen = new Set();
  const items = [];
  let totalBytes = 0;
  for (const { label, target } of entries || []) {
    if (!target || seen.has(target)) continue;
    seen.add(target);
    const bytes = estimateRenderTargetBytes(target);
    totalBytes += bytes;
    items.push({
      label,
      width: target.width || 0,
      height: target.height || 0,
      cube: Boolean(target.isWebGLCubeRenderTarget),
      bytes,
    });
  }
  return { count: items.length, totalBytes, totalMB: +(totalBytes / 1048576).toFixed(2), items };
}

/* ----------------------------------------------------------------------- *
 * Scene inventories
 * ----------------------------------------------------------------------- */

function lightKind(light) {
  if (light.isPointLight) return 'point';
  if (light.isSpotLight) return 'spot';
  if (light.isDirectionalLight) return 'directional';
  if (light.isHemisphereLight) return 'hemisphere';
  if (light.isAmbientLight) return 'ambient';
  return 'other';
}

/**
 * Light counts and shadow map allocation. `shadow.map` exists only after a shadow render, so
 * call after at least one frame.
 * @param {object} scene
 */
export function collectShadowStats(scene) {
  const lights = { total: 0, point: 0, spot: 0, directional: 0, hemisphere: 0, ambient: 0, other: 0 };
  const shadowMaps = [];
  let shadowCasters = 0;
  scene?.traverse?.((obj) => {
    if (obj.isLight) {
      lights.total += 1;
      lights[lightKind(obj)] += 1;
      if (obj.castShadow) {
        const map = obj.shadow?.map;
        shadowMaps.push({
          kind: lightKind(obj),
          mapSize: obj.shadow?.mapSize ? obj.shadow.mapSize.x : null,
          allocated: Boolean(map),
          bytes: map ? estimateRenderTargetBytes(map) : 0,
        });
      }
    }
    if (obj.isMesh && obj.castShadow && obj.visible) shadowCasters += 1;
  });
  const allocated = shadowMaps.filter((m) => m.allocated);
  return {
    lights,
    shadowLights: shadowMaps.length,
    shadowMapsAllocated: allocated.length,
    shadowMapBytes: allocated.reduce((a, m) => a + m.bytes, 0),
    shadowCasters,
    shadowMaps,
  };
}

function materialSignature(mat) {
  const mapKeys = [
    'map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap',
    'alphaMap', 'aoMap', 'bumpMap', 'displacementMap',
  ];
  const parts = [
    mat.type,
    mat.color?.getHexString?.() ?? '',
    mat.emissive?.getHexString?.() ?? '',
    mat.roughness ?? '',
    mat.metalness ?? '',
    mat.opacity ?? '',
    mat.transparent ? 't' : '',
    mat.side ?? '',
    mat.envMapIntensity ?? '',
    mat.userData?.bbReflective === true ? 'r' : '',
  ];
  for (const key of mapKeys) {
    const tex = mat[key];
    parts.push(tex ? `${key}:${tex.source?.uuid ?? tex.uuid}` : '');
  }
  return parts.join('|');
}

/**
 * Distinct THREE material objects versus distinct look-alike signatures. A large gap is the
 * duplicate-material cost that material instances are meant to remove (Phase 4 input).
 * @param {object} scene
 */
export function collectMaterialStats(scene) {
  const materials = new Set();
  const signatures = new Set();
  const textures = new Set();
  let meshes = 0;
  const mapKeys = [
    'map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap', 'alphaMap', 'aoMap',
  ];
  scene?.traverse?.((obj) => {
    if (!obj.isMesh) return;
    meshes += 1;
    const list = Array.isArray(obj.material) ? obj.material : [obj.material];
    for (const mat of list) {
      if (!mat) continue;
      materials.add(mat);
      signatures.add(materialSignature(mat));
      for (const key of mapKeys) {
        if (mat[key]) textures.add(mat[key].source?.uuid ?? mat[key].uuid);
      }
    }
  });
  return {
    meshes,
    distinctMaterials: materials.size,
    distinctSignatures: signatures.size,
    duplicateMaterials: Math.max(0, materials.size - signatures.size),
    distinctTextureSources: textures.size,
  };
}

/* ----------------------------------------------------------------------- *
 * Renderer snapshot
 * ----------------------------------------------------------------------- */

/**
 * Snapshot of renderer.info plus scene inventories. The caller is responsible for
 * `renderer.info.reset()` and one render before calling, otherwise draw calls and triangles
 * accumulate across shadow and post passes (see measureGpuSnapshot).
 * @param {{ renderer: object, scene: object, renderTargets?: Array<{label:string,target:object|null}> }} args
 */
export function collectRenderStats({ renderer, scene, renderTargets = [] }) {
  const info = renderer?.info;
  const render = info?.render || {};
  const memory = info?.memory || {};
  return {
    drawCalls: render.calls ?? null,
    triangles: render.triangles ?? null,
    lines: render.lines ?? null,
    points: render.points ?? null,
    programs: Array.isArray(info?.programs) ? info.programs.length : null,
    geometries: memory.geometries ?? null,
    textures: memory.textures ?? null,
    pixelRatio: renderer?.getPixelRatio?.() ?? null,
    shadows: collectShadowStats(scene),
    materials: collectMaterialStats(scene),
    renderTargets: summarizeRenderTargets(renderTargets),
  };
}

/* ----------------------------------------------------------------------- *
 * GPU timer (EXT_disjoint_timer_query_webgl2)
 * ----------------------------------------------------------------------- */

/**
 * GPU frame timer. Returns `{ available: false }` where the extension is missing (many
 * browsers hide it for fingerprinting reasons); results must then be labelled unavailable
 * rather than guessed. Queries resolve a few frames late, so call `poll()` each frame.
 * @param {object} renderer
 */
export function createGpuTimer(renderer) {
  const gl = renderer?.getContext?.();
  const ext = gl?.getExtension?.('EXT_disjoint_timer_query_webgl2');
  if (!gl || !ext || typeof gl.createQuery !== 'function') {
    return {
      available: false,
      begin() {},
      end() {},
      poll() {},
      results: () => [],
      dispose() {},
    };
  }
  const pending = [];
  const samplesMs = [];
  let active = null;
  return {
    available: true,
    begin() {
      if (active) return;
      const q = gl.createQuery();
      gl.beginQuery(ext.TIME_ELAPSED_EXT, q);
      active = q;
    },
    end() {
      if (!active) return;
      gl.endQuery(ext.TIME_ELAPSED_EXT);
      pending.push(active);
      active = null;
    },
    poll() {
      const disjoint = gl.getParameter(ext.GPU_DISJOINT_EXT);
      while (pending.length) {
        const q = pending[0];
        if (!gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE)) break;
        pending.shift();
        if (!disjoint) {
          samplesMs.push(gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6);
        }
        gl.deleteQuery(q);
      }
    },
    results: () => [...samplesMs],
    dispose() {
      for (const q of pending) gl.deleteQuery(q);
      pending.length = 0;
      samplesMs.length = 0;
    },
  };
}
