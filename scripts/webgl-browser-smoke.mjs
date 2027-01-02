#!/usr/bin/env node
/**
 * Automated WebGL browser smoke: real Chromium, real WebGL, real editor and player.
 *
 * Three verification levels exist in this repo and they are NOT interchangeable:
 *   1. HTML / chunk smoke      scripts/software-browser-smoke.mjs  (no browser, no WebGL)
 *   2. Software-rendered WebGL this script on a machine without a GPU (SwiftShader / llvmpipe)
 *   3. Physical GPU            public/dev/browserSmokeAcceptance.js in a browser on real hardware,
 *                              or this script with `--gpu` on a machine whose renderer is a GPU
 * The report states which one actually ran (from the WebGL renderer string, not from a flag)
 * and sets `hardwareGpuVerified: false` for anything software-rendered. A passing software run
 * proves the code paths initialise and render; it says nothing about GPU drivers, performance
 * or visual fidelity on real hardware.
 *
 * It never skips silently: no browser, no WebGL context, a lost context, a timeout or a
 * first-party console error is a failure with a screenshot and the console log saved.
 *
 * Usage:
 *   node scripts/webgl-browser-smoke.mjs                    start `vite` itself, test editor + player
 *   node scripts/webgl-browser-smoke.mjs --url http://127.0.0.1:5173
 *   node scripts/webgl-browser-smoke.mjs --require-dist     also boot the production player from dist/
 *   node scripts/webgl-browser-smoke.mjs --gpu              do not force software WebGL
 * Environment: CHROME_PATH to pick a browser. Output: test-results/webgl-smoke/
 */
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { SOFTWARE_WEBGL_FLAGS, findBrowser, launchBrowser } from './lib/cdpBrowser.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'test-results', 'webgl-smoke');
const args = process.argv.slice(2);
const flag = (n) => args.includes(n);
const opt = (n) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : null; };

const TOTAL_BUDGET_MS = Number(opt('--budget-ms')) || 8 * 60 * 1000;
const STEP_TIMEOUT_MS = 90000;
const LEVEL = opt('--level') || 'test-room';
const startedAt = Date.now();

const steps = [];
let browser;
let page;
let viteChild = null;
let viteLog = '';
let distServer = null;

/** Console / network noise that is not a first-party failure. */
const IGNORED_CONSOLE = [
  /GL Driver Message .*GPU stall due to ReadPixels/i, // SwiftShader performance hint, not an error
  /\[vite\]/i,
];

function overBudget() { return Date.now() - startedAt > TOTAL_BUDGET_MS; }

async function freePort() {
  return new Promise((resolve, reject) => {
    const s = net.createServer();
    s.listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => resolve(port)); });
    s.on('error', reject);
  });
}

async function startVite() {
  const port = await freePort();
  const viteBin = path.join(ROOT, 'node_modules', 'vite', 'bin', 'vite.js');
  viteChild = spawn(process.execPath, [viteBin, '--port', String(port), '--host', '127.0.0.1', '--strictPort'], {
    cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'],
  });
  viteChild.stdout.on('data', (d) => { viteLog += d; });
  viteChild.stderr.on('data', (d) => { viteLog += d; });
  const base = `http://127.0.0.1:${port}`;
  const deadline = Date.now() + 60000;
  while (Date.now() < deadline) {
    if (viteChild.exitCode != null) throw new Error(`vite exited early: ${viteLog.slice(-500)}`);
    try { if ((await fetch(`${base}/`)).ok) return base; } catch { /* not up yet */ }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`vite did not start within 60s: ${viteLog.slice(-500)}`);
}

const MIME = {
  '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css',
  '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.glb': 'model/gltf-binary',
  '.wasm': 'application/wasm', '.hdr': 'application/octet-stream', '.svg': 'image/svg+xml',
};

/** Plain static server over dist/: no dev APIs, no Vite. */
async function startDistServer() {
  const dist = path.join(ROOT, 'dist');
  if (!fs.existsSync(path.join(dist, 'player.html'))) return null;
  const server = http.createServer((req, res) => {
    const rel = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    const file = path.normalize(path.join(dist, rel === '/' ? 'index.html' : rel));
    if (!file.startsWith(dist) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
      res.statusCode = 404; res.end('not found'); return;
    }
    res.setHeader('Content-Type', MIME[path.extname(file).toLowerCase()] || 'application/octet-stream');
    fs.createReadStream(file).pipe(res);
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  distServer = server;
  return `http://127.0.0.1:${server.address().port}`;
}

/** Runs one named step with a bounded timeout and records timing + diagnostics. */
async function step(name, fn, { fatal = false, screenshot = true } = {}) {
  const t0 = Date.now();
  const mark = page?.mark();
  const rec = { name, ok: false, ms: 0 };
  steps.push(rec);
  try {
    if (overBudget()) throw new Error(`total budget of ${TOTAL_BUDGET_MS}ms exceeded before step`);
    rec.details = await Promise.race([
      fn(),
      new Promise((_, rej) => setTimeout(() => rej(new Error(`step timeout ${STEP_TIMEOUT_MS * 2}ms`)), STEP_TIMEOUT_MS * 2)),
    ]);
    rec.ok = true;
  } catch (err) {
    rec.error = err.message;
    try { if (screenshot && page) rec.screenshot = path.relative(ROOT, await page.screenshot(path.join(OUT, `${name}.png`))); } catch { /* page gone */ }
  }
  if (page && mark) {
    const seen = page.since(mark);
    const errors = seen.console.filter((c) => (c.type === 'error' || c.type === 'assert')
      && !IGNORED_CONSOLE.some((re) => re.test(c.text)));
    rec.consoleErrors = [
      ...errors.map((e) => `${e.text} @ ${e.url}`),
      ...seen.exceptions.map((e) => `EXCEPTION ${e.text}`),
      ...seen.failedRequests.map((f) => `HTTP ${f.status} ${f.url}`),
    ];
    if (rec.consoleErrors.length && rec.ok) {
      rec.ok = false;
      rec.error = `first-party console/network errors: ${rec.consoleErrors.slice(0, 3).join(' | ')}`;
    }
  }
  rec.ms = Date.now() - t0;
  console.log(`${rec.ok ? 'PASS' : 'FAIL'}  ${name}  (${rec.ms}ms)${rec.ok ? '' : `\n      ${rec.error}`}`);
  if (!rec.ok && fatal) throw new Error(`fatal step failed: ${name}`);
  return rec.ok;
}

const GL_PROBE = `(() => {
  const c = document.createElement('canvas');
  const gl = c.getContext('webgl2');
  if (!gl) return { webgl2: false };
  const ext = gl.getExtension('WEBGL_debug_renderer_info');
  return {
    webgl2: true,
    renderer: ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER),
    version: gl.getParameter(gl.VERSION),
    maxTextureSize: gl.getParameter(gl.MAX_TEXTURE_SIZE),
    lost: gl.isContextLost(),
  };
})()`;

/** Tracks every WebGL context so disposal / loss can be checked without touching app code. */
const CONTEXT_TRACKER = `(() => {
  if (window.__bbSmokeCtx) return;
  window.__bbSmokeCtx = [];
  // Draw calls per canvas, so a preview can be proven to render and not just to exist.
  for (const name of ['drawArrays', 'drawElements', 'drawArraysInstanced', 'drawElementsInstanced', 'drawRangeElements']) {
    const draw = WebGL2RenderingContext.prototype[name];
    WebGL2RenderingContext.prototype[name] = function (...args) {
      this.canvas.__bbDraws = (this.canvas.__bbDraws || 0) + 1;
      return draw.apply(this, args);
    };
  }
  const orig = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (type, ...rest) {
    const ctx = orig.call(this, type, ...rest);
    // Weak refs: the tracker must not keep a leaked renderer alive itself, otherwise it would
    // hide (or fake) the very leak it is looking for.
    if (ctx && /webgl/i.test(String(type)) && !window.__bbSmokeCtx.some((e) => e.ctx.deref() === ctx)) {
      window.__bbSmokeCtx.push({ ctx: new WeakRef(ctx), canvas: new WeakRef(this) });
    }
    return ctx;
  };
})();`;

const CTX_STATS = `(() => {
  const all = (window.__bbSmokeCtx || [])
    .map((e) => ({ ctx: e.ctx.deref(), canvas: e.canvas.deref() }))
    .filter((e) => e.ctx && e.canvas); // collected = released, i.e. not a leak
  return {
    created: (window.__bbSmokeCtx || []).length,
    collected: (window.__bbSmokeCtx || []).length - all.length,
    // A closed preview hands its context back on purpose; only a lost context still on the page is a fault.
    lost: all.filter((e) => e.canvas.isConnected && e.ctx.isContextLost()).length,
    attachedLive: all.filter((e) => e.canvas.isConnected && !e.ctx.isContextLost()).length,
    detachedLive: all.filter((e) => !e.canvas.isConnected && !e.ctx.isContextLost()).length,
  };
})()`;

/** Force a GC first so only genuinely retained contexts count as live. */
async function ctxStats() {
  await page.send('HeapProfiler.collectGarbage').catch(() => {});
  await page.sleep(150);
  return page.evaluate(CTX_STATS);
}

const near = (a, b, eps) => Math.hypot(...a.map((v, i) => v - b[i])) <= eps;

async function clickTab(label) {
  const r = await page.evaluate(`(() => {
    const t = [...document.querySelectorAll('.bb-workspace-tab')].find((x) => x.textContent.trim() === ${JSON.stringify(label)});
    if (!t) return 'missing';
    t.click();
    return 'ok';
  })()`);
  if (r !== 'ok') throw new Error(`workspace tab "${label}" ${r}`);
}

async function clickPlayButton(label) {
  const r = await page.evaluate(`(() => {
    // Stop is an icon-only button, so its name is the aria-label rather than its text.
    const b = [...document.querySelectorAll('.bb-seg--play button')].find((x) => (x.getAttribute('aria-label') || x.textContent.trim()) === ${JSON.stringify(label)});
    if (!b) return 'missing';
    if (b.disabled) return 'disabled';
    b.click();
    return 'ok';
  })()`);
  if (r !== 'ok') throw new Error(`${label} button ${r}`);
}

async function canvasCenter(selector = 'canvas') {
  const c = await page.evaluate(`(() => {
    const el = [...document.querySelectorAll(${JSON.stringify(selector)})].find((e) => e.offsetParent !== null);
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height };
  })()`);
  if (!c) throw new Error('no visible canvas');
  return c;
}

/**
 * An uncovered point on the floating preview's own canvas. The first canvas on the page is the
 * Level viewport, which sits behind that window, so its centre can land on the preview's chrome.
 */
async function previewCanvasPoint() {
  const point = await page.evaluate(`(() => {
    const area = (el) => el.clientWidth * el.clientHeight;
    const canvases = [...document.querySelectorAll('canvas:not(.bb-viewport-canvas)')]
      .filter((el) => el.offsetParent !== null)
      .sort((a, b) => area(b) - area(a));
    for (const el of canvases) {
      const r = el.getBoundingClientRect();
      for (const down of [0.65, 0.5, 0.8]) {
        const x = r.left + r.width / 2;
        const y = r.top + r.height * down;
        if (document.elementFromPoint(x, y) === el) return { x, y };
      }
    }
    return null;
  })()`);
  if (!point) throw new Error('no uncovered preview canvas to drag on');
  return point;
}

const RT = 'window.__bloodboundViewport.getRuntime()';

async function main() {
  fs.rmSync(OUT, { recursive: true, force: true });
  fs.mkdirSync(OUT, { recursive: true });

  const exe = opt('--browser-path') || findBrowser();
  const software = !flag('--gpu');
  const launchOptions = {
    browserPath: exe,
    flags: software ? SOFTWARE_WEBGL_FLAGS : ['--ignore-gpu-blocklist', '--enable-webgl'],
  };
  browser = await launchBrowser(launchOptions);
  page = await browser.newPage();
  await page.onEvaluateOnNewDocument(CONTEXT_TRACKER);

  const base = opt('--url') || await startVite();
  console.log(`browser: ${browser.version} · app: ${base} · mode: ${software ? 'forced software WebGL' : 'default GL (--gpu)'}`);

  let glInfo = null;
  await step('webgl-capability', async () => {
    await page.navigate('about:blank');
    glInfo = await page.evaluate(GL_PROBE);
    if (!glInfo.webgl2) throw new Error('WebGL2 context could not be created (never skipped silently)');
    if (glInfo.lost) throw new Error('WebGL context lost immediately');
    return glInfo;
  }, { fatal: true });

  const isSoftware = /swiftshader|llvmpipe|software|softpipe|microsoft basic|mesa offscreen/i.test(glInfo.renderer || '');

  // ---- Editor ----------------------------------------------------------------------------
  await step('editor-boot-and-level-render', async () => {
    await page.navigate(`${base}/`);
    await page.waitFor(`!!${RT}?.sceneView?.renderer`, { label: 'editor runtime + renderer', timeoutMs: STEP_TIMEOUT_MS });
    await page.waitFor(`(${RT}.world?.actors?.length || 0) > 0`, { label: 'a level loaded', timeoutMs: STEP_TIMEOUT_MS });
    const snap = await page.evaluate(`window.__bloodboundViewport.measureGpuSnapshot()`);
    if (!snap || !(snap.drawCalls > 0) || !(snap.triangles > 0)) {
      throw new Error(`level did not render: ${JSON.stringify(snap)}`);
    }
    const info = await page.evaluate(`(() => {
      const rt = ${RT};
      const gl = rt.sceneView.renderer.getContext();
      return {
        level: rt.world.name, actors: rt.world.actors.length, mode: rt.mode,
        contextLost: gl.isContextLost(), canvas: [rt.canvas.width, rt.canvas.height],
      };
    })()`);
    if (info.contextLost) throw new Error('editor WebGL context lost');
    if (info.mode !== 'edit') throw new Error(`editor started in mode ${info.mode}`);
    return { ...info, drawCalls: snap.drawCalls, triangles: snap.triangles };
  }, { fatal: true });

  await step('multi-viewport-switching', async () => {
    const out = {};
    for (const [layout, expected] of [['quad', 4], ['dual-h', 2], ['triple', 3], ['single', 1]]) {
      await page.evaluate(`window.__bloodboundViewport.setPrefs({ layoutMode: ${JSON.stringify(layout)} })`);
      await page.waitFor(`${RT}.viewportPanes?.length === ${expected}`, { label: `${layout} -> ${expected} panes`, timeoutMs: 15000 });
      const snap = await page.evaluate('window.__bloodboundViewport.measureGpuSnapshot()');
      if (!(snap.drawCalls > 0)) throw new Error(`${layout}: nothing rendered`);
      out[layout] = { panes: expected, drawCalls: snap.drawCalls };
    }
    return out;
  });

  await step('level-camera-movement-persists', async () => {
    await page.evaluate(`window.__bloodboundViewport.setPrefs({ layoutMode: 'single' })`);
    await page.waitFor(`${RT}.viewportPanes?.length === 1`, { timeoutMs: 15000 });
    // RMB-drag in the Level viewport looks around (fly camera), so orientation counts as movement.
    const pose = () => page.evaluate(`(() => { const c = ${RT}.sceneView.camera; return [c.position.x, c.position.y, c.position.z, c.quaternion.x, c.quaternion.y, c.quaternion.z]; })()`);
    const p0 = await pose();
    const c = await canvasCenter();
    await page.mouseDrag({ x: c.x, y: c.y }, { x: c.x + 140, y: c.y - 60 }, { button: 'right' });
    await page.sleep(400);
    const p1 = await pose();
    if (near(p0, p1, 1e-4)) throw new Error('right-drag did not move the Level camera');
    await page.sleep(800);
    const p2 = await pose();
    if (!near(p1, p2, 0.02)) throw new Error(`camera reverted after the drag: ${JSON.stringify({ p1, p2 })}`);
    // Switch layouts and back; the pane must keep its pose.
    await page.evaluate(`window.__bloodboundViewport.setPrefs({ layoutMode: 'dual-h' })`);
    await page.waitFor(`${RT}.viewportPanes?.length === 2`, { timeoutMs: 15000 });
    await page.evaluate(`window.__bloodboundViewport.setPrefs({ layoutMode: 'single' })`);
    await page.waitFor(`${RT}.viewportPanes?.length === 1`, { timeoutMs: 15000 });
    await page.sleep(500);
    const p3 = await pose();
    if (!near(p1, p3, 0.05)) throw new Error(`pose lost across layout switch: ${JSON.stringify({ p1, p3 })}`);
    return { moved: Math.hypot(...p1.map((v, i) => v - p0[i])).toFixed(3) };
  });

  await step('editor-play-stop-cycles', async () => {
    const mem = () => page.evaluate(`(() => { const i = ${RT}.sceneView.renderer.info.memory; return { geometries: i.geometries, textures: i.textures }; })()`);
    const samples = [];
    for (let i = 0; i < 3; i += 1) {
      await clickPlayButton('Play');
      await page.waitFor(`${RT}.mode === 'play' && !${RT}._playPending`, { label: `Play #${i + 1} entered play mode`, timeoutMs: 60000 });
      // Wait for a few drawn frames instead of counting inside a short window: software WebGL on a
      // CI runner can take over 1.5s between frames, and this step checks that Play renders, not how
      // fast. Renders in one synchronous pass count once, so a single multi-pass frame is not enough.
      // (Counts renderer.render because info.render.frame is reset by the stats tooling.)
      const frames = await page.evaluate(`(async () => {
        const r = ${RT}.sceneView.renderer;
        const orig = r.render;
        let n = 0;
        let inFrame = false;
        r.render = function (...a) {
          if (!inFrame) { inFrame = true; n += 1; queueMicrotask(() => { inFrame = false; }); }
          return orig.apply(this, a);
        };
        const end = performance.now() + 25000;
        while (n < 3 && performance.now() < end) await new Promise((res) => setTimeout(res, 100));
        r.render = orig;
        return n;
      })()`, { timeoutMs: 40000 });
      const err = await page.evaluate(`${RT}._frameErrorMessage || null`);
      if (err) throw new Error(`frame error during Play: ${err}`);
      if (frames < 3) throw new Error(`Play mode is not rendering frames (${frames} frames in 25s)`);
      await clickPlayButton('Stop');
      await page.waitFor(`${RT}.mode === 'edit'`, { label: `Stop #${i + 1} returned to edit`, timeoutMs: 30000 });
      await page.sleep(500);
      samples.push(await mem());
    }
    // Repeated Play/Stop must not keep accumulating GPU resources after the first warm cycle.
    const [, b, c] = samples;
    if (c.geometries > b.geometries + 5 || c.textures > b.textures + 5) {
      throw new Error(`GPU resources grow across Play/Stop: ${JSON.stringify(samples)}`);
    }
    const lost = await page.evaluate(`${RT}.sceneView.renderer.getContext().isContextLost()`);
    if (lost) throw new Error('WebGL context lost after Play/Stop');
    return { samples };
  });

  // ---- Previews + workspace disposal ------------------------------------------------------
  const previewStep = (name, tab) => step(name, async () => {
    await clickTab(tab);
    await page.waitFor('window.__bbPreviewRigs?.size === 1', { label: `${tab} preview rig up`, timeoutMs: 60000 });
    await page.waitFor(`(() => { const r = [...window.__bbPreviewRigs][0]; return !!r?.camera?.position; })()`, { timeoutMs: 20000 });
    await page.sleep(1500);
    const stats = await ctxStats();
    if (stats.lost > 0) throw new Error(`a WebGL context was lost: ${JSON.stringify(stats)}`);
    const pose = () => page.evaluate(`(() => { const c = [...window.__bbPreviewRigs][0].camera; return [c.position.x, c.position.y, c.position.z, c.quaternion.x, c.quaternion.y, c.quaternion.z]; })()`);
    const a = await pose();
    const c = await previewCanvasPoint();
    await page.mouseDrag({ x: c.x, y: c.y }, { x: c.x + 120, y: c.y - 50 }, { button: 'right' });
    await page.sleep(300);
    const b = await pose();
    const moved = Math.hypot(...a.map((v, i) => v - b[i]));
    if (moved < 1e-4) throw new Error(`${tab} preview camera did not respond to a right-drag`);
    await page.sleep(1000);
    const d = await pose();
    const drift = Math.hypot(...b.map((v, i) => v - d[i]));
    if (drift > 0.02) throw new Error(`${tab} preview camera reverted after moving (drift ${drift.toFixed(4)})`);
    return { moved: +moved.toFixed(3), contexts: stats };
  });

  await previewStep('characters-preview-init-and-camera', 'Avatars');
  await clickTab('Avatars');
  await page.waitFor('window.__bbPreviewRigs?.size === 0', { label: 'Avatars float closed', timeoutMs: 30000 });
  await previewStep('animation-preview-init-and-camera', 'Motion Shop');
  await clickTab('Motion Shop');
  await page.waitFor('window.__bbPreviewRigs?.size === 0', { label: 'Motion Shop float closed', timeoutMs: 30000 });

  await step('workspace-switch-disposal', async () => {
    const results = [];
    for (let cycle = 0; cycle < 3; cycle += 1) {
      for (const tab of ['Avatars', 'Motion Shop']) {
        await clickTab(tab);
        await page.waitFor('window.__bbPreviewRigs?.size >= 1', { label: `${tab} rig (cycle ${cycle})`, timeoutMs: 60000 });
      }
      await clickTab('Level Editor');
      await page.waitFor('window.__bbPreviewRigs?.size === 0', { label: `rigs disposed leaving previews (cycle ${cycle})`, timeoutMs: 30000 });
      await page.waitFor(`!!${RT}?.sceneView?.renderer`, { timeoutMs: 30000 });
      await page.sleep(400);
      results.push(await ctxStats());
    }
    const last = results.at(-1);
    if (last.lost > 0) throw new Error(`context lost while switching workspaces: ${JSON.stringify(results)}`);
    // After a forced GC, a released workspace leaves no live context behind; a leak shows up as growth.
    if (last.detachedLive > 3 || last.detachedLive > results[0].detachedLive + 1) throw new Error(`WebGL contexts leak across workspace switches: ${JSON.stringify(results)}`);
    const snap = await page.evaluate('window.__bloodboundViewport.measureGpuSnapshot()');
    if (!(snap.drawCalls > 0)) throw new Error('Level viewport does not render after returning from previews');
    return { cycles: results };
  });

  // ---- Asset editor previews: they render, and closing them releases their context ----------
  await step('asset-editor-previews', async () => {
    const editors = [
      { tool: 'Light Works', canvas: '.bb-lensflare-preview > canvas', animated: true },
      // Sky Works opens on its owned-map sky scene; "Done editing" then shows the look preview.
      {
        tool: 'Sky Works',
        canvas: '.bb-skybox-preview__host > canvas',
        sceneCanvas: '.bb-skybox-editor .bb-owned-map-viewport__host > canvas',
        animated: true,
        button: 'Done editing',
      },
      { tool: 'Textures', canvas: '.bb-texture-preview > canvas', animated: false },
      { tool: 'Visual FX', canvas: '.bb-particle-preview-canvas', animated: true },
      { tool: 'Materials', canvas: '.bb-mesh-preview-canvas', animated: true },
    ];
    // Icon buttons carry their name in aria-label and have no text.
    const byName = (selector, text) => `[...document.querySelectorAll(${JSON.stringify(selector)})].find((x) => (x.getAttribute('aria-label') || x.textContent.trim()) === ${JSON.stringify(text)})`;
    const clickText = (selector, text) => page.evaluate(`(() => {
      const b = ${byName(selector, text)};
      b?.click();
      return Boolean(b);
    })()`);
    const rounds = [];
    for (let round = 0; round < 2; round += 1) {
      const seen = {};
      for (const editor of editors) {
        const el = `document.querySelector(${JSON.stringify(editor.canvas)})`;
        if (!(await clickText('.bb-workspace-tool', editor.tool))) throw new Error(`tool button "${editor.tool}" missing`);
        if (editor.button) {
          const hasButton = `Boolean(${byName('button', editor.button)})`;
          const sceneEl = `document.querySelector(${JSON.stringify(editor.sceneCanvas)})`;
          // The scene canvas and the look preview are different elements. Wait for the scene (its
          // button) before looking, then for the button to go before checking the look preview.
          await page.waitFor(`(${hasButton}) && ${sceneEl}?.__bbDraws > 0`, { label: `${editor.tool} sky scene draws`, timeoutMs: 60000 });
          await clickText('button', editor.button);
          await page.waitFor(`!(${hasButton})`, { label: `${editor.tool} sky scene closed`, timeoutMs: 30000 });
        }
        await page.waitFor(`${el}?.__bbDraws > 0 && ${el}.clientWidth > 50 && ${el}.clientHeight > 50`, { label: `${editor.tool} preview draws`, timeoutMs: 60000 });
        if (editor.animated) {
          const before = await page.evaluate(`${el}.__bbDraws`);
          await page.waitFor(`${el}?.__bbDraws > ${before}`, { label: `${editor.tool} preview keeps drawing`, timeoutMs: 25000 });
        }
        const size = await page.evaluate(`[${el}.clientWidth, ${el}.clientHeight]`);
        await clickText('.bb-workspace-tool', editor.tool);
        await page.waitFor(`!${el}`, { label: `${editor.tool} closed`, timeoutMs: 30000 });
        await page.sleep(300);
        seen[editor.tool] = { size, contexts: await ctxStats() };
      }
      rounds.push({ seen, contexts: await ctxStats() });
    }
    const [first, last] = [rounds[0].contexts, rounds.at(-1).contexts];
    if (last.lost > 0) throw new Error(`a WebGL context was lost: ${JSON.stringify(rounds)}`);
    if (last.detachedLive > first.detachedLive + 1) throw new Error(`asset editor previews leak WebGL contexts: ${JSON.stringify(rounds)}`);
    return { rounds };
  });

  // ---- Standalone player (dev server) -----------------------------------------------------
  // The editor checks are done. A software-rendered editor tab stays busy after the preview steps and stalled the
  // next page load by about a minute, so close that browser and give each player check a fresh one. `editorPage`
  // stays as the collector for console output.
  await browser.close();
  const editorPage = page;
  const playerStep = (name, origin) => step(name, async () => {
    browser = await launchBrowser(launchOptions);
    const p2 = await browser.newPage();
    await p2.onEvaluateOnNewDocument(CONTEXT_TRACKER);
    page = p2;
    try {
      await p2.navigate(`${origin}/player.html?level=${encodeURIComponent(LEVEL)}`);
      await p2.waitFor('!!window.__bbPlayer', { label: 'player runtime', timeoutMs: STEP_TIMEOUT_MS });
      const status = await p2.evaluate(`document.getElementById('status')?.dataset.error`);
      if (status === 'true') throw new Error(`player boot error: ${await p2.evaluate(`document.getElementById('status').textContent`)}`);
      // Release the Start hold so gameplay frames run, not just held ones.
      await p2.evaluate(`window.__bbPlayer.setStartHold(false)`);
      await p2.sleep(2500);
      const info = await p2.evaluate(`(() => {
        const rt = window.__bbPlayer;
        const sv = rt.sceneView;
        const r = sv.renderer;
        return {
          level: window.__bbPlayerLevel,
          frames: r.info.render.frame,
          calls: r.info.render.calls,
          triangles: r.info.render.triangles,
          lost: r.getContext().isContextLost(),
          frameError: rt._frameErrorMessage || null,
        };
      })()`);
      if (info.lost) throw new Error('player WebGL context lost');
      if (info.frameError) throw new Error(`player frame error: ${info.frameError}`);
      if (!(info.frames > 10)) throw new Error(`player is not rendering frames: ${JSON.stringify(info)}`);
      if (!(info.calls > 0 && info.triangles > 0)) throw new Error(`player drew nothing: ${JSON.stringify(info)}`);
      return info;
    } finally {
      await p2.screenshot(path.join(OUT, `${name}-final.png`)).catch(() => {});
      // Fold this page's diagnostics into the step before restoring the editor collector.
      const seen = p2.since({ console: 0, exceptions: 0, failed: 0 });
      editorPage.consoleLog.push(...seen.console);
      editorPage.exceptions.push(...seen.exceptions);
      editorPage.failedRequests.push(...seen.failedRequests);
      p2.close();
      await browser.close();
      page = editorPage;
    }
  }, { screenshot: false });

  await playerStep('standalone-player-startup-dev', base);

  let distBase = null;
  try { distBase = await startDistServer(); } catch (err) { console.log(`dist server: ${err.message}`); }
  if (distBase) await playerStep('standalone-player-startup-dist', distBase);
  else if (flag('--require-dist')) {
    steps.push({ name: 'standalone-player-startup-dist', ok: false, ms: 0, error: 'dist/ missing — run `npm run build` first (--require-dist)' });
    console.log('FAIL  standalone-player-startup-dist\n      dist/ missing');
  } else {
    steps.push({ name: 'standalone-player-startup-dist', ok: true, skipped: true, ms: 0, details: 'dist/ not built; pass --require-dist to make this mandatory' });
    console.log('SKIP  standalone-player-startup-dist (dist/ not built; --require-dist makes this mandatory)');
  }

  return { base, isSoftware, glInfo };
}

let outcome = null;
let fatalError = null;
try {
  outcome = await main();
} catch (err) {
  fatalError = err.message;
  console.error(`webgl-browser-smoke aborted: ${err.message}`);
}

const failed = steps.filter((s) => !s.ok);
const ok = !fatalError && failed.length === 0 && steps.length > 0;
const glInfo = outcome?.glInfo;
const report = {
  ok,
  kind: outcome?.isSoftware ? 'software-webgl' : (glInfo?.webgl2 ? 'gpu-webgl' : 'none'),
  // Only a physical-GPU renderer string on a machine you ran this on yourself can set this, and it
  // is still not a substitute for the manual hardware checklist (visual fidelity, perf, drivers).
  hardwareGpuVerified: Boolean(glInfo?.webgl2 && !outcome?.isSoftware),
  note: outcome?.isSoftware
    ? 'Software-rendered WebGL (CPU rasteriser). Proves init/render/lifecycle paths; NOT GPU validation.'
    : 'Renderer reports a non-software device; still run the manual hardware checklist for fidelity/perf.',
  browser: browser?.version,
  renderer: glInfo?.renderer,
  fatalError,
  durationMs: Date.now() - startedAt,
  steps,
};
fs.mkdirSync(OUT, { recursive: true });
fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(report, null, 2));
if (viteLog) fs.writeFileSync(path.join(OUT, 'vite.log'), viteLog);
if (page) fs.writeFileSync(path.join(OUT, 'console.json'), JSON.stringify({ console: page.consoleLog, exceptions: page.exceptions, failedRequests: page.failedRequests }, null, 2));

console.log(`\nwebgl-browser-smoke ${ok ? 'PASS' : 'FAIL'} · ${report.kind} · hardwareGpuVerified=${report.hardwareGpuVerified} · ${steps.filter((s) => s.ok).length}/${steps.length} steps · ${(report.durationMs / 1000).toFixed(1)}s`);
console.log(`renderer: ${report.renderer}`);
console.log(`report: ${path.relative(ROOT, path.join(OUT, 'report.json'))}`);

try { await browser?.close(); } catch { /* ignore */ }
try { viteChild?.kill(); } catch { /* ignore */ }
try { distServer?.close(); } catch { /* ignore */ }
process.exit(ok ? 0 : 1);
