/**
 * Render baseline scenario runner (browser side, loaded over CDP or the console).
 *
 * Editor:  import('/src/dev/renderBaselineRunner.js').then(m => m.runRenderBaseline({ label: 'test-room' }))
 * Player:  open /player.html?level=<name>, then the same import with no arguments (uses window.__bbPlayer).
 *
 * Measures the level that is currently loaded. Run it once per level / camera bookmark; the
 * A/B scenarios toggle one feature at a time and always restore it. Output is plain JSON plus a
 * Markdown table (`result.markdown`) to paste into docs/perf/RENDER_BASELINE_<date>.md.
 *
 * Method (see docs/perf/RENDER_BASELINE_METHOD.md): fixed camera, WARMUP frames discarded, SAMPLE
 * frames recorded, RUNS runs per scenario, report median and p95. Frame interval is vsync-bound,
 * so CPU render time (outermost renderer.render) and GPU time (when the timer extension exists)
 * are reported next to it.
 */
import {
  collectRenderStats,
  createGpuTimer,
  summarizeRuns,
  summarizeSamples,
} from '../runtime/renderStats.js';

const DEFAULTS = { warmupFrames: 120, sampleFrames: 300, runs: 3, stallMs: 250 };

const frame = () => new Promise((r) => requestAnimationFrame(r));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function resolveRuntime(runtime) {
  if (runtime) return runtime;
  if (typeof window === 'undefined') return null;
  return window.__bbPlayer || window.__bloodboundViewport?.getRuntime?.() || null;
}

/** Every render target we can attribute, with a label for the memory table. */
export function gatherRenderTargets(sceneView) {
  const out = [];
  const scene = sceneView?.scene;
  scene?.traverse?.((obj) => {
    if (obj.isCubeCamera && obj.renderTarget) {
      out.push({ label: 'probe cube', target: obj.renderTarget });
    }
    if (typeof obj.getRenderTarget === 'function' && (obj.isReflector || obj.isRefractor || obj.isWater)) {
      out.push({ label: 'reflector/refractor', target: obj.getRenderTarget() });
    }
  });
  for (const entry of sceneView?.planarFloorReflector?.entries || []) {
    const t = entry.reflector?.getRenderTarget?.();
    if (t) out.push({ label: 'planar floor', target: t });
  }
  const pp = sceneView?.postProcessingController;
  if (pp?.composer) {
    out.push({ label: 'composer input', target: pp.composer.inputBuffer });
    out.push({ label: 'composer output', target: pp.composer.outputBuffer });
  }
  const ssr = pp?._ssrPass;
  if (ssr) {
    for (const key of [
      'beautyRenderTarget', 'prevRenderTarget', 'normalRenderTarget', 'metalnessRenderTarget',
      'ssrRenderTarget', 'blurRenderTarget', 'blurRenderTarget2',
    ]) {
      out.push({ label: `ssr ${key}`, target: ssr[key] });
    }
  }
  const lights = [];
  scene?.traverse?.((obj) => {
    if (obj.isLight && obj.castShadow && obj.shadow?.map) lights.push(obj.shadow.map);
  });
  lights.forEach((t, i) => out.push({ label: `shadow map ${i}`, target: t }));
  return out.filter((e) => e.target);
}

export function describeConditions(runtime) {
  const sv = runtime?.sceneView;
  const renderer = sv?.renderer;
  const canvas = renderer?.domElement;
  let gpu = null;
  try {
    const gl = renderer?.getContext?.();
    const dbg = gl?.getExtension?.('WEBGL_debug_renderer_info');
    gpu = dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : null;
  } catch { /* ignore */ }
  const cam = sv?.camera;
  return {
    capturedAt: new Date().toISOString(),
    userAgent: navigator.userAgent,
    gpu: gpu || 'unavailable (WEBGL_debug_renderer_info hidden)',
    hardwareConcurrency: navigator.hardwareConcurrency ?? null,
    deviceMemoryGB: navigator.deviceMemory ?? null,
    devicePixelRatio: window.devicePixelRatio,
    rendererPixelRatio: renderer?.getPixelRatio?.() ?? null,
    canvasBuffer: canvas ? { w: canvas.width, h: canvas.height } : null,
    shadowMap: renderer?.shadowMap
      ? { enabled: renderer.shadowMap.enabled, type: renderer.shadowMap.type }
      : null,
    camera: cam
      ? { position: cam.position.toArray().map((n) => +n.toFixed(3)), fov: cam.fov ?? null }
      : null,
    url: location.href,
    note: 'Target is 1920x1080, DPR 1. Record any deviation here before comparing runs.',
  };
}

/** One feature off at a time. Each setup returns a restore function. */
export const DEFAULT_SCENARIOS = [
  { id: 'baseline', label: 'Baseline', setup: () => () => {} },
  {
    id: 'shadows_off',
    label: 'Shadows off',
    setup: ({ sceneView }) => {
      const r = sceneView.renderer;
      const prev = r.shadowMap.enabled;
      r.shadowMap.enabled = false;
      sceneView.scene.traverse((o) => { if (o.material) [].concat(o.material).forEach((m) => { m.needsUpdate = true; }); });
      return () => {
        r.shadowMap.enabled = prev;
        sceneView.scene.traverse((o) => { if (o.material) [].concat(o.material).forEach((m) => { m.needsUpdate = true; }); });
      };
    },
  },
  {
    id: 'pp_off',
    label: 'Post-processing off',
    setup: ({ sceneView }) => {
      // Play and the player ignore postProcessingPreview (that is an editor-only toggle), so
      // switch the map-level master flag instead. Private field: dev harness only.
      const prev = sceneView._postProcessing;
      if (!prev) return () => {};
      sceneView._postProcessing = { ...prev, enabled: false };
      return () => { sceneView._postProcessing = prev; };
    },
  },
  {
    id: 'planar_off',
    label: 'Planar reflectors off',
    setup: ({ sceneView }) => {
      // sync() re-stamps reflector.visible every frame, so force a zero budget instead.
      const mgr = sceneView.planarFloorReflector;
      if (!mgr) return () => {};
      const original = mgr.sync.bind(mgr);
      mgr.sync = (renderer, options = {}) => original(renderer, { ...options, maxCount: 0 });
      return () => { delete mgr.sync; };
    },
  },
  {
    id: 'pixel_ratio_half',
    label: 'Pixel ratio 0.5 (fill-rate sensitivity)',
    setup: ({ sceneView }) => {
      const r = sceneView.renderer;
      const prev = r.getPixelRatio();
      r.setPixelRatio(prev * 0.5);
      return () => r.setPixelRatio(prev);
    },
  },
];

/**
 * Wrap renderer.render so CPU submit time is summed per frame and one GPU timer query spans
 * every render call of the frame. Shadow, planar and composer passes each call renderer.render,
 * so bracketing each call would only time the smallest pass. The first render of a frame opens
 * the query (begin is idempotent while open); the sampling loop closes it on its next tick.
 */
function instrumentRenderer(renderer, timer) {
  const original = renderer.render.bind(renderer);
  let depth = 0;
  let cpuMs = 0;
  renderer.render = (...args) => {
    const outer = depth === 0;
    if (outer) timer.begin();
    const t0 = performance.now();
    depth += 1;
    try { return original(...args); } finally {
      depth -= 1;
      if (outer) cpuMs += performance.now() - t0;
    }
  };
  return {
    takeCpuMs() {
      const v = cpuMs;
      cpuMs = 0;
      return v;
    },
    restore() { renderer.render = original; },
  };
}

async function measureOnce(ctx, { warmupFrames, sampleFrames, stallMs }) {
  const { renderer } = ctx.sceneView;
  const timer = createGpuTimer(renderer);
  const probe = instrumentRenderer(renderer, timer);
  const intervals = [];
  const cpu = [];
  let stalls = 0;
  try {
    for (let i = 0; i < warmupFrames; i += 1) {
      await frame();
      timer.end();
      timer.poll();
    }
    probe.takeCpuMs();
    let last = performance.now();
    while (intervals.length < sampleFrames) {
      await frame();
      timer.end();
      timer.poll();
      const now = performance.now();
      const dt = now - last;
      last = now;
      const frameCpu = probe.takeCpuMs();
      if (dt > stallMs) { stalls += 1; if (stalls > 40) break; continue; }
      intervals.push(dt);
      cpu.push(frameCpu);
    }
    // Queries resolve a few frames late.
    for (let i = 0; i < 6; i += 1) { await frame(); timer.end(); timer.poll(); }
    return {
      frameInterval: summarizeSamples(intervals),
      cpuRender: summarizeSamples(cpu),
      gpu: timer.available
        ? summarizeSamples(timer.results())
        : { available: false },
      stalls,
    };
  } finally {
    probe.restore();
    timer.dispose();
  }
}

function snapshotStats(ctx) {
  const { sceneView } = ctx;
  const { renderer } = sceneView;
  // renderer.info.autoReset zeroes the counters at the start of every top-level render()
  // call, so with the composer on only the last (tiny) pass would be counted. Turn it off for
  // exactly one frame to get the whole frame including shadow, planar and post passes.
  const prevAutoReset = renderer.info.autoReset;
  renderer.info.autoReset = false;
  renderer.info.reset();
  return frame().then(() => frame()).then(() => {
    const stats = collectRenderStats({
      renderer,
      scene: sceneView.scene,
      renderTargets: gatherRenderTargets(sceneView),
    });
    let probes = 0;
    sceneView.scene.traverse((o) => { if (o.userData?.bbReflectionProbe) probes += 1; });
    stats.planarReflectors = sceneView.planarFloorReflector?.entries?.length ?? 0;
    stats.probes = probes;
    stats.ssrActive = Boolean(sceneView.postProcessingController?._ssrPass);
    stats.composerActive = Boolean(sceneView.postProcessingController?.composer);
    renderer.info.autoReset = prevAutoReset;
    // Two frames elapsed; report per-frame counts.
    if (Number.isFinite(stats.drawCalls)) stats.drawCalls = Math.round(stats.drawCalls / 2);
    if (Number.isFinite(stats.triangles)) stats.triangles = Math.round(stats.triangles / 2);
    return stats;
  });
}

function toMarkdown(label, rows) {
  const f = (n, d = 2) => (Number.isFinite(n) ? n.toFixed(d) : 'n/a');
  const s0 = rows[0]?.stats;
  const facts = s0
    ? `Meshes ${s0.materials.meshes}, materials ${s0.materials.distinctMaterials} (${s0.materials.distinctSignatures} distinct looks), lights ${s0.shadows.lights.total} (${s0.shadows.shadowLights} cast shadows, ${s0.shadows.shadowCasters} caster meshes), planar reflectors ${s0.planarReflectors}, probes ${s0.probes}, composer ${s0.composerActive ? 'on' : 'off'}, SSR ${s0.ssrActive ? 'on' : 'off'}, geometries ${s0.geometries}, textures ${s0.textures}.`
    : '';
  const head = [
    `### ${label}`,
    '',
    facts,
    '',
    '| Scenario | Frame median ms | Frame p95 ms | CPU render ms | GPU ms (median) | Draw calls | Triangles | Programs | RT MB |',
    '| --- | --- | --- | --- | --- | --- | --- | --- | --- |',
  ];
  const body = rows.map((r) => {
    const gpuMedian = r.gpu?.available === false ? 'unavailable' : f(r.gpu?.medianMs);
    return `| ${r.label} | ${f(r.frameInterval.medianMs)} | ${f(r.frameInterval.worstP95Ms)} | ${f(r.cpuRender.medianMs)} | ${gpuMedian} | ${r.stats.drawCalls ?? 'n/a'} | ${r.stats.triangles ?? 'n/a'} | ${r.stats.programs ?? 'n/a'} | ${r.stats.renderTargets.totalMB} |`;
  });
  return [...head, ...body, ''].join('\n');
}

/**
 * @param {{
 *   runtime?: object, label?: string, scenarios?: typeof DEFAULT_SCENARIOS,
 *   warmupFrames?: number, sampleFrames?: number, runs?: number, stallMs?: number,
 * }} [options]
 */
export async function runRenderBaseline(options = {}) {
  const runtime = resolveRuntime(options.runtime);
  if (!runtime?.sceneView?.renderer) {
    throw new Error('No runtime found. Open the editor or /player.html?level=<name> first.');
  }
  const cfg = { ...DEFAULTS, ...options };
  const scenarios = options.scenarios || DEFAULT_SCENARIOS;
  const ctx = { runtime, sceneView: runtime.sceneView };
  const label = options.label || (typeof window !== 'undefined' ? window.__bbPlayerLevel : null) || 'current level';
  const conditions = describeConditions(runtime);

  const rows = [];
  for (const scenario of scenarios) {
    const restore = scenario.setup(ctx) || (() => {});
    try {
      await sleep(200);
      const runs = [];
      for (let i = 0; i < cfg.runs; i += 1) runs.push(await measureOnce(ctx, cfg));
      const stats = await snapshotStats(ctx);
      const gpuRuns = runs.map((r) => r.gpu).filter((g) => g && g.available !== false);
      rows.push({
        id: scenario.id,
        label: scenario.label,
        frameInterval: summarizeRuns(runs.map((r) => r.frameInterval)),
        cpuRender: summarizeRuns(runs.map((r) => r.cpuRender)),
        gpu: gpuRuns.length ? summarizeRuns(gpuRuns) : { available: false },
        stalls: runs.reduce((a, r) => a + r.stalls, 0),
        stats,
      });
    } finally {
      restore();
      await sleep(200);
    }
  }
  return { label, config: { ...cfg }, conditions, rows, markdown: toMarkdown(label, rows) };
}
