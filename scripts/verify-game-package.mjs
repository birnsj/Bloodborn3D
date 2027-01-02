#!/usr/bin/env node
/**
 * Verifies a game package produced by `npm run package:game` by running it the way a player would:
 * an ordinary static HTTP server (no dev APIs), a real browser, software WebGL.
 *
 *   npm run package:verify -- --dir dist-game [--level <name> ...] [--compare dist] [--no-root]
 *
 * Checks: manifest integrity (every file present, sha256 matches, nothing unlisted, no forbidden names),
 * then for each entry level (default: the levels in the manifest) the player boots, renders frames and
 * triggers no failed request or console error. With `--compare <full build dir>` the same level is also
 * run from that directory and the set of content URLs the player requested must be identical: the package
 * resolves the same content as the full build. Software WebGL, not a GPU check.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkPackagePath } from '../src/assets/gamePackagePlan.js';
import { MANIFEST_NAME, unreferencedPrefabFetches } from './lib/gamePackage.mjs';
import { findBrowser, launchBrowser, SOFTWARE_WEBGL_FLAGS } from './lib/cdpBrowser.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const argv = process.argv.slice(2);
const values = (n) => argv.flatMap((a, i) => (a === `--${n}` && argv[i + 1] ? [argv[i + 1]] : []));
const value = (n, d = null) => values(n)[0] ?? d;
const flag = (n) => argv.includes(`--${n}`);

const dir = path.resolve(root, value('dir', 'dist-game'));
const compareDir = value('compare') ? path.resolve(root, value('compare')) : null;

const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.wasm': 'application/wasm', '.png': 'image/png', '.jpg': 'image/jpeg', '.glb': 'model/gltf-binary', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.webp': 'image/webp' };

/** Plain static server: exact files only, no SPA fallback, no API. 404 for everything else. */
function serve(base) {
  const hits = [];
  const server = http.createServer((req, res) => {
    let rel = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (rel.endsWith('/')) rel += 'index.html'; // what every ordinary static host does for directories
    const file = path.normalize(path.join(base, rel));
    const ok = file.startsWith(base + path.sep) && fs.existsSync(file) && fs.statSync(file).isFile();
    hits.push({ rel, status: ok ? 200 : 404 });
    if (!ok) { res.statusCode = 404; res.end('not found'); return; }
    res.setHeader('Content-Type', MIME[path.extname(file).toLowerCase()] || 'application/octet-stream');
    fs.createReadStream(file).pipe(res);
  });
  return new Promise((r) => server.listen(0, '127.0.0.1', () => r({ server, hits, origin: `http://127.0.0.1:${server.address().port}` })));
}

function checkManifest() {
  const problems = [];
  const mpath = path.join(dir, MANIFEST_NAME);
  if (!fs.existsSync(mpath)) return { problems: [`${MANIFEST_NAME} not found in ${dir}`], manifest: null };
  const manifest = JSON.parse(fs.readFileSync(mpath, 'utf8'));
  const listed = new Set();
  for (const f of manifest.files) {
    listed.add(f.path);
    const abs = path.join(dir, ...f.path.split('/'));
    if (!fs.existsSync(abs)) { problems.push(`listed but missing: ${f.path}`); continue; }
    const h = crypto.createHash('sha256').update(fs.readFileSync(abs)).digest('hex');
    if (h !== f.sha256) problems.push(`hash mismatch: ${f.path}`);
    if (f.kind !== 'build' && f.kind !== 'registry') {
      const safe = checkPackagePath(f.path.replace(/^assets\//, 'assets/'));
      if (!safe.ok) problems.push(`forbidden content shipped: ${f.path} (${safe.reason})`);
    }
  }
  const walk = (d) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) walk(p);
      else {
        const rel = path.relative(dir, p).replace(/\\/g, '/');
        if (rel !== MANIFEST_NAME && !listed.has(rel)) problems.push(`on disk but not in the manifest: ${rel}`);
      }
    }
  };
  walk(dir);
  for (const f of manifest.files) {
    if (/(?:credential|token|secret|\.env|\.pem|-staging|\.tmp)/i.test(f.path)) problems.push(`suspicious name shipped: ${f.path}`);
    if (/^(?:src|vite-plugins|docs|dev)\//.test(f.path)) problems.push(`non-runtime folder shipped: ${f.path}`);
  }
  if (manifest.files.some((f) => /\/main-[^/]+\.js$/.test(f.path))) problems.push('editor entry chunk shipped');
  return { problems, manifest };
}

const contentUrls = (urls) => [...new Set(urls
  .map((u) => new URL(u).pathname)
  .filter((p) => /^\/(?:assets|characters|animations|vendor)\//.test(p) && !/^\/assets\/[^/]+\.(?:js|css|wasm)$/.test(p)))].sort();

/** Lazy textures, meshes and clips keep arriving after the first frames; wait until no request is new for a while. */
async function waitForQuietRequests(page, { quietMs = 2500, timeoutMs = 30000 } = {}) {
  const end = Date.now() + timeoutMs;
  let count = -1;
  let since = Date.now();
  while (Date.now() < end) {
    const now = await page.evaluate(`performance.getEntriesByType('resource').length`);
    if (now !== count) { count = now; since = Date.now(); } else if (Date.now() - since >= quietMs) return;
    await page.sleep(250);
  }
}

async function runLevel(browser, origin, url, label) {
  const page = await browser.newPage();
  // The default resource log holds 250 entries; a full build requests more, which hid its later files.
  await page.onEvaluateOnNewDocument('performance.setResourceTimingBufferSize(10000)');
  try {
    await page.navigate(`${origin}${url}`);
    await page.waitFor('(() => { const p = window.__bbPlayer; return !!p && p.sceneView.renderer.info.render.frame > 5; })()', { label: `${label} renders frames`, timeoutMs: 90000 });
    await waitForQuietRequests(page);
    const status = await page.evaluate(`document.getElementById('status')?.dataset.error === 'true' ? document.getElementById('status').textContent : null`);
    const stats = await page.evaluate(`(() => { const p = window.__bbPlayer; const r = p.sceneView.renderer; return { actors: p.world?.actors?.length ?? null, calls: r.info.render.calls, triangles: r.info.render.triangles, frameError: p._frameErrorMessage || null, level: window.__bbPlayerLevel }; })()`);
    const requested = await page.evaluate(`performance.getEntriesByType('resource').map((e) => e.name)`);
    const consoleErrors = page.consoleLog.filter((c) => c.type === 'error').map((c) => c.text);
    return { label, status, stats, requested: contentUrls(requested), failed: page.failedRequests.map((f) => `${f.status} ${f.url}`), consoleErrors, exceptions: page.exceptions.map((e) => e.text) };
  } finally {
    await page.navigate('about:blank').catch(() => {});
    page.close();
  }
}

async function main() {
  const { problems: manifestProblems, manifest } = checkManifest();
  const results = { manifestProblems, levels: [], compare: [], ok: false };
  console.log(`manifest: ${manifest ? `${manifest.files.length} files, ${manifestProblems.length} problem(s)` : 'MISSING'}`);
  for (const p of manifestProblems) console.log(`  PROBLEM ${p}`);

  const levels = values('level').length
    ? values('level')
    : (manifest?.entries || []).filter((e) => e.id.startsWith('level_')).map((e) => e.name);
  if (!levels.length) manifestProblems.push('no entry levels to verify (pass --level)');

  const browser = await launchBrowser({ browserPath: findBrowser(), flags: SOFTWARE_WEBGL_FLAGS });
  const readRegistry = (base) => JSON.parse(fs.readFileSync(path.join(base, 'assets', 'registry.json'), 'utf8'));
  const pkgRegistry = readRegistry(dir);
  const fullRegistry = compareDir ? readRegistry(compareDir) : null;
  const pkg = await serve(dir);
  const full = compareDir ? await serve(compareDir) : null;
  try {
    const targets = levels.map((l) => ({ url: `/player.html?level=${encodeURIComponent(l)}`, label: l }));
    if (!flag('no-root')) targets.push({ url: '/', label: '(site root, Starting Map)' });
    for (const t of targets) {
      let r;
      try { r = await runLevel(browser, pkg.origin, t.url, t.label); } catch (err) { r = { label: t.label, error: String(err.message || err) }; }
      results.levels.push(r);
      const bad = r.error || r.status || r.failed?.length || r.consoleErrors?.length || r.exceptions?.length || r.stats?.frameError;
      console.log(`${bad ? 'FAIL' : 'PASS'}  packaged  ${t.label}${r.stats ? `  actors=${r.stats.actors} draws=${r.stats.calls} tris=${r.stats.triangles} content-urls=${r.requested.length}` : ''}`);
      if (bad) console.log(`      ${JSON.stringify({ error: r.error, status: r.status, failed: r.failed, consoleErrors: r.consoleErrors, exceptions: r.exceptions, frameError: r.stats?.frameError })}`);
      if (full && !bad && t.label !== '(site root, Starting Map)') {
        const f = await runLevel(browser, full.origin, t.url, `${t.label} (full build)`).catch((e) => ({ error: String(e.message || e) }));
        const notInPkg = (f.requested || []).filter((u) => !r.requested.includes(u));
        const eagerOnly = unreferencedPrefabFetches(notInPkg, fullRegistry, pkgRegistry);
        const missingInPkg = notInPkg.filter((u) => !eagerOnly.includes(u));
        const extraInPkg = r.requested.filter((u) => !(f.requested || []).includes(u));
        const same = !f.error && !missingInPkg.length && !extraInPkg.length && f.stats?.actors === r.stats.actors;
        results.compare.push({ level: t.label, same, eagerOnlyPrefabFetches: eagerOnly.length, fullCalls: f.stats?.calls, pkgCalls: r.stats.calls, fullTriangles: f.stats?.triangles, pkgTriangles: r.stats.triangles, fullActors: f.stats?.actors, pkgActors: r.stats.actors, missingInPkg, extraInPkg, fullError: f.error || null });
        console.log(`${same ? 'PASS' : 'FAIL'}  equivalent to full build  ${t.label}  (content URLs ${r.requested.length} vs ${(f.requested || []).length - eagerOnly.length} + ${eagerOnly.length} unreferenced-prefab prefetches; actors ${r.stats.actors} vs ${f.stats?.actors}; draws ${r.stats.calls} vs ${f.stats?.calls}; tris ${r.stats.triangles} vs ${f.stats?.triangles})`);
        if (!same) console.log(`      ${JSON.stringify({ missingInPkg, extraInPkg, fullError: f.error })}`);
      }
    }
  } finally {
    await browser.close();
    pkg.server.close();
    full?.server.close();
  }

  const levelFail = results.levels.some((r) => r.error || r.status || r.failed?.length || r.consoleErrors?.length || r.exceptions?.length || r.stats?.frameError);
  const compareFail = results.compare.some((c) => !c.same);
  results.ok = !manifestProblems.length && !levelFail && !compareFail;
  const outFile = path.join(dir, '..', 'test-results', 'game-package-verify.json');
  fs.mkdirSync(path.dirname(outFile), { recursive: true });
  fs.writeFileSync(outFile, `${JSON.stringify(results, null, 2)}\n`);
  console.log(`\npackage verification ${results.ok ? 'PASS' : 'FAIL'} (software WebGL, static HTTP server, no dev APIs) · report: ${path.relative(root, outFile)}`);
  process.exit(results.ok ? 0 : 1);
}

main().catch((err) => { console.error(err?.stack || err); process.exit(2); });
