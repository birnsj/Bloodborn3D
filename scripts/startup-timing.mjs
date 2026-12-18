#!/usr/bin/env node
/**
 * Measures cold-start time of a production build in a real browser with a throttled network.
 * Used for the bundle work in docs/perf/. Software WebGL, so absolute numbers are not GPU numbers;
 * compare two builds on the same machine only.
 *
 *   node scripts/startup-timing.mjs --dist dist [--dist-b dist-before] [--runs 3] [--mbps 20] [--rtt 40]
 *
 * Editor: navigation start -> Level viewport renderer up (`__bloodboundViewport`). A plain static server has no dev APIs,
 * so no level loads; this is shell + viewport readiness, which is what the bundle work affects.
 * Player: navigation start -> `window.__bbPlayer` exists and has rendered frames.
 * Network cache is disabled per run so every run is a cold download.
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { findBrowser, launchBrowser, SOFTWARE_WEBGL_FLAGS } from './lib/cdpBrowser.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const opt = (n, d) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : d; };
const dists = [opt('--dist', 'dist'), opt('--dist-b', null)].filter(Boolean);
const RUNS = Number(opt('--runs', 3));
const MBPS = Number(opt('--mbps', 20));
const RTT = Number(opt('--rtt', 40));
const LEVEL = opt('--level', 'test-room');

const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.wasm': 'application/wasm', '.png': 'image/png', '.glb': 'model/gltf-binary' };

function serve(dir) {
  const server = http.createServer((req, res) => {
    const rel = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    const file = path.normalize(path.join(dir, rel));
    if (!file.startsWith(dir) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.statusCode = 404; res.end('not found'); return; }
    const ext = path.extname(file);
    res.setHeader('Content-Type', MIME[ext] || 'application/octet-stream');
    // Real hosts compress text; measure the compressed transfer, as a browser would receive it.
    if (/\.(js|css|html|json)$/.test(ext) && /gzip/.test(req.headers['accept-encoding'] || '')) {
      res.setHeader('Content-Encoding', 'gzip');
      res.end(zlib.gzipSync(fs.readFileSync(file), { level: 6 }));
    } else {
      fs.createReadStream(file).pipe(res);
    }
  });
  return new Promise((r) => server.listen(0, '127.0.0.1', () => r(server)));
}

const median = (xs) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)];

async function measure(browser, base, kind) {
  const page = await browser.newPage();
  await page.send('Network.setCacheDisabled', { cacheDisabled: true });
  await page.send('Network.emulateNetworkConditions', {
    offline: false, latency: RTT, downloadThroughput: (MBPS * 1e6) / 8, uploadThroughput: (MBPS * 1e6) / 8,
  });
  const t0 = Date.now();
  let bytes = 0;
  if (kind === 'editor') {
    await page.navigate(`${base}/index.html`);
    await page.waitFor('!!window.__bloodboundViewport?.getRuntime?.()?.sceneView?.renderer', { timeoutMs: 120000 });
  } else {
    await page.navigate(`${base}/player.html?level=${LEVEL}`);
    await page.waitFor('!!window.__bbPlayer && window.__bbPlayer.sceneView.renderer.info.render.frame > 2', { timeoutMs: 120000 });
  }
  const ms = Date.now() - t0;
  bytes = await page.evaluate(`performance.getEntriesByType('resource').filter(e => /\\.(js|css)$/.test(new URL(e.name).pathname)).reduce((n, e) => n + (e.transferSize || 0), 0)`);
  const jsCount = await page.evaluate(`performance.getEntriesByType('resource').filter(e => /\\.js$/.test(new URL(e.name).pathname)).length`);
  await page.navigate('about:blank').catch(() => {}); // stop this page's render loop before the next run
  await page.close();
  return { ms, bytes, jsCount };
}

const browser = await launchBrowser({ browserPath: findBrowser(), flags: SOFTWARE_WEBGL_FLAGS });
const results = {};
try {
  for (const dir of dists) {
    const abs = path.resolve(root, dir);
    const server = await serve(abs);
    const base = `http://127.0.0.1:${server.address().port}`;
    for (const kind of ['editor', 'player']) {
      const runs = [];
      for (let i = 0; i < RUNS; i += 1) runs.push(await measure(browser, base, kind));
      results[`${dir}:${kind}`] = {
        medianMs: median(runs.map((r) => r.ms)),
        runsMs: runs.map((r) => r.ms),
        jsCssTransferKB: Math.round(median(runs.map((r) => r.bytes)) / 1024),
        jsRequests: runs[0].jsCount,
      };
      console.log(dir, kind, JSON.stringify(results[`${dir}:${kind}`]));
    }
    server.close();
  }
} finally {
  await browser.close();
}
console.log(JSON.stringify({ network: `${MBPS} Mbps, ${RTT} ms RTT`, softwareWebGL: true, results }, null, 2));
process.exit(0);
