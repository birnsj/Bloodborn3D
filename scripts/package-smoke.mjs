#!/usr/bin/env node
/**
 * Package Game smoke: build, package each level into a temporary folder, serve it with the package's own
 * play server, then start and play it in a headless browser.
 *
 *   npm run smoke:package
 *   npm run smoke:package -- --level gameplay-test      only this level (repeatable)
 *   options: --gpu (do not force software WebGL)  --skip-build (package the existing dist/)
 *            --keep (leave the temporary packages on disk)
 *
 * Test aids, applied from outside the game: headless Chrome cannot capture the mouse, so pointer lock is
 * stubbed; the player is healed, moved next to an enemy and (first person) turned toward it; enemy AI is
 * paused for the movement and look checks. Real mouse capture and Play.bat still need a manual check.
 * Output: test-results/package-smoke/. See docs/ACCEPTANCE_GAME_PACKAGING.md.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { findBrowser, launchBrowser, SOFTWARE_WEBGL_FLAGS } from './lib/cdpBrowser.mjs';
import { runPackageGameJob, runViteProductionBuild } from './lib/packageGameJob.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'test-results', 'package-smoke');
const argv = process.argv.slice(2);
const flag = (n) => argv.includes(`--${n}`);
const values = (n) => argv.flatMap((a, i) => (a === `--${n}` && argv[i + 1] ? [argv[i + 1]] : []));

const LEVELS = values('level').length ? values('level') : ['gameplay-test', 'isometric-test'];
const VIEW = { width: 960, height: 540 };
const GPU_FLAGS = ['--ignore-gpu-blocklist', '--enable-gpu', ...(process.platform === 'win32' ? ['--use-angle=d3d11'] : [])];

const INIT = `(() => {
  performance.setResourceTimingBufferSize(10000);
  let locked = null;
  const changed = () => setTimeout(() => document.dispatchEvent(new Event('pointerlockchange')), 0);
  Object.defineProperty(Document.prototype, 'pointerLockElement', { configurable: true, get: () => locked });
  HTMLCanvasElement.prototype.requestPointerLock = function () { locked = this; changed(); return Promise.resolve(); };
  Document.prototype.exitPointerLock = () => { locked = null; changed(); };
})()`;

// ---- In-page helpers ------------------------------------------------------------------------------
const RT = 'window.__bbPlayer';
const STATE = `(() => { const rt = ${RT}; const p = rt.physics.getPlayerPositionMeters();
  return { x: p.x, y: p.y, z: p.z, yaw: rt.player.yaw, hp: rt.getPlayHealth('player')?.currentHealth ?? null, dead: rt._playerDead }; })()`;
const HEAL = `${RT}.healPlayHealth('player', 1000)`;
const ENEMIES = `${RT}._enemyPlay.list().map((e) => ({ id: e.actorId, name: ${RT}.world.getActor(e.actorId)?.name,
  hp: ${RT}._playHealth.get(e.actorId)?.currentHealth ?? null, ragdolled: e.ragdolled }))`;
const PAUSE_AI = `(() => { const s = ${RT}._enemyPlay; window.__ai = [s.update, s.afterStep]; s.update = () => {}; s.afterStep = () => {}; })()`;
const RESUME_AI = `(() => { const s = ${RT}._enemyPlay; [s.update, s.afterStep] = window.__ai; })()`;
const frames = (n) => `new Promise((done) => { let left = ${n}; const f = () => (--left ? requestAnimationFrame(f) : done()); requestAnimationFrame(f); })`;

/** World position of an enemy's chest bone, or just above its pawn root. */
const chestOf = (id) => `(() => { const rt = ${RT}; const e = rt._enemyPlay.list().find((x) => x.actorId === ${JSON.stringify(id)});
  let bone = null; e.hitRoot.traverse((o) => { if (!bone && o.isBone && /spine2|spine1|chest|spine/i.test(o.name)) bone = o; });
  const v = rt.player.camera.position.clone();
  if (bone) bone.getWorldPosition(v); else { e.root.getWorldPosition(v); v.y += 0.4; }
  return [v.x, v.y, v.z]; })()`;

/** Move the player to a clear line on the enemy, using the game's own ray. Returns false when there is none. */
const placeNear = (id, distance) => `(() => { const rt = ${RT}; const ph = rt.physics; const c = ${chestOf(id)};
  const y = ph.getPlayerPositionMeters().y;
  for (let a = 0; a < 48; a += 1) {
    const angle = a * Math.PI / 24;
    const s = { x: c[0] + Math.sin(angle) * ${distance}, y, z: c[2] + Math.cos(angle) * ${distance} };
    const from = { x: s.x, y: y + 0.4, z: s.z };
    const d = { x: c[0] - from.x, y: c[1] - from.y, z: c[2] - from.z };
    const len = Math.hypot(d.x, d.y, d.z);
    const dir = { x: d.x / len, y: d.y / len, z: d.z / len };
    const hit = ph.castPlayRay(from, dir, len);
    if (hit && hit.distance < len - 0.7) continue;
    // The enemy's gun sits to one side of its body, so both sides must be clear too.
    if ([-1, 1].some((k) => ph.castPlayRay({ x: from.x - dir.z * k, y: from.y + 0.25, z: from.z + dir.x * k }, dir, len - 0.5))) continue;
    if (!ph.castPlayRay(from, { x: 0, y: -1, z: 0 }, 3)) continue;
    ph.playerBody.setTranslation(s, true); ph.playerBody.setLinvel({ x: 0, y: 0, z: 0 }, true); ph.resetAccumulator();
    rt.player.yaw = Math.atan2(s.x - c[0], s.z - c[2]);
    return true;
  }
  return false; })()`;

// ---- Input ----------------------------------------------------------------------------------------
const KEYS = { KeyW: ['w', 87], KeyA: ['a', 65], KeyS: ['s', 83], KeyD: ['d', 68], Space: [' ', 32], Enter: ['Enter', 13] };

function key(page, code, down) {
  const [name, vk] = KEYS[code];
  const text = code === 'Enter' ? '\r' : name;
  return page.send('Input.dispatchKeyEvent', { type: down ? 'keyDown' : 'keyUp', code, key: name, windowsVirtualKeyCode: vk, ...(down ? { text } : {}) });
}

const mouse = (page, type, x, y, extra = {}) => page.send('Input.dispatchMouseEvent', { type, x, y, ...extra });

async function click(page, x = VIEW.width / 2, y = VIEW.height / 2) {
  await mouse(page, 'mouseMoved', x, y, { buttons: 0 });
  await mouse(page, 'mousePressed', x, y, { button: 'left', buttons: 1, clickCount: 1 });
  await page.sleep(60);
  await mouse(page, 'mouseReleased', x, y, { button: 'left', buttons: 0, clickCount: 1 });
  await page.evaluate(frames(2));
}

/** Hold a key until `done(state)` or the time runs out; returns the last state. */
async function holdUntil(page, code, done, timeoutMs = 10000) {
  const end = Date.now() + timeoutMs;
  await key(page, code, true);
  let state = await page.evaluate(STATE);
  while (!done(state) && Date.now() < end) {
    await page.sleep(100);
    state = await page.evaluate(STATE);
  }
  await key(page, code, false);
  await page.sleep(300);
  return state;
}

const need = (condition, message) => { if (!condition) throw new Error(message); };

// ---- The play-through -----------------------------------------------------------------------------
async function playLevel(page, origin, level, record) {
  const shot = (name) => page.screenshot(path.join(OUT, `${level}-${name}.png`));
  const check = async (name, fn) => {
    const t0 = Date.now();
    try {
      const details = await fn();
      record.checks.push({ name, ok: true, ms: Date.now() - t0, details });
      console.log(`  PASS  ${name}  (${Date.now() - t0}ms)`);
    } catch (err) {
      record.checks.push({ name, ok: false, ms: Date.now() - t0, error: err.message });
      console.log(`  FAIL  ${name}\n        ${err.message}`);
      await shot('failure').catch(() => {});
      throw err;
    }
  };
  let cursorAim = false;
  let target = null;

  await check('start screen', async () => {
    const t0 = Date.now();
    await page.navigate(origin);
    await page.waitFor(`document.getElementById('boot')?.dataset.ready === 'true' || document.getElementById('status')?.dataset.error === 'true'`, { timeoutMs: 180000, label: 'Start screen' });
    const readyMs = Date.now() - t0;
    need(await page.evaluate(`document.getElementById('status').dataset.error !== 'true'`), 'the player reported a boot error');
    const booted = await page.evaluate('window.__bbPlayerLevel');
    need(booted === level, `booted "${booted}" instead of "${level}"`);
    await shot('start');
    return { readyMs };
  });

  await check('start press', async () => {
    await click(page);
    await page.sleep(500);
    need(await page.evaluate(`document.getElementById('boot').hidden`), 'the Start screen did not close');
    need(await page.evaluate('!document.pointerLockElement'), 'the Start press also captured the mouse');
    cursorAim = await page.evaluate(`${RT}.player.aimMode === 'cursor'`);
    await click(page);
    if (!cursorAim) need(await page.evaluate('!!document.pointerLockElement'), 'a click did not ask for mouse capture');
    return { aim: cursorAim ? 'cursor' : 'crosshair' };
  });

  await check('movement and jump', async () => {
    await page.evaluate(PAUSE_AI);
    const moved = {};
    for (const code of ['KeyW', 'KeyS', 'KeyA', 'KeyD']) {
      await page.evaluate(HEAL);
      const a = await page.evaluate(STATE);
      const distance = (s) => Math.hypot(s.x - a.x, s.z - a.z);
      moved[code] = +distance(await holdUntil(page, code, (s) => distance(s) >= 0.5, 4000)).toFixed(2);
    }
    // A wall may block one direction at the spawn point, so one key per axis is enough.
    need(Math.max(moved.KeyW, moved.KeyS) >= 0.3 && Math.max(moved.KeyA, moved.KeyD) >= 0.3, `player did not move: ${JSON.stringify(moved)}`);
    await page.sleep(500);
    const ground = (await page.evaluate(STATE)).y;
    const top = await holdUntil(page, 'Space', (s) => s.y - ground >= 0.2, 5000);
    need(top.y - ground >= 0.2, 'jump did not leave the ground');
    return { moved };
  });

  await check('look', async () => {
    await page.sleep(1000);
    const before = (await page.evaluate(STATE)).yaw;
    const y = VIEW.height / 2;
    if (cursorAim) {
      await page.mouseDrag({ x: VIEW.width * 0.35, y }, { x: VIEW.width * 0.6, y }, { button: 'right' });
    } else {
      for (let i = 1; i <= 8; i += 1) {
        await mouse(page, 'mouseMoved', VIEW.width / 2 + i * 20, y, { buttons: 0 });
        await page.sleep(30);
      }
    }
    await page.evaluate(frames(3));
    const turned = (await page.evaluate(STATE)).yaw - before;
    need(Math.abs(turned) > 0.05, `view did not turn (${turned.toFixed(3)} rad)`);
    await page.evaluate(RESUME_AI);
    return { turned: +turned.toFixed(3) };
  });

  await check('enemy damages player', async () => {
    const enemies = await page.evaluate(ENEMIES);
    need(enemies.length > 0, 'this level has no enemies');
    const tried = [];
    for (const enemy of enemies.slice(0, 5)) {
      await page.evaluate(HEAL);
      if (!(await page.evaluate(placeNear(enemy.id, 5)))) continue;
      tried.push(enemy.name);
      const full = (await page.evaluate(STATE)).hp;
      try {
        await page.waitFor(`${RT}.getPlayHealth('player').currentHealth < ${full}`, { timeoutMs: 20000, intervalMs: 100, label: `${enemy.name} hits the player` });
      } catch {
        continue;
      }
      target = enemy;
      await shot('under-fire');
      return { enemy: enemy.name };
    }
    throw new Error(`no enemy damaged the player (tried ${tried.join(', ') || 'none with a clear line'})`);
  });

  await check('shooting and ragdoll', async () => {
    const health = async () => (await page.evaluate(ENEMIES)).find((e) => e.id === target.id);
    const trail = [(await health()).hp];
    for (let attempt = 0; attempt < 24 && trail.at(-1) > 0; attempt += 1) {
      await page.evaluate(HEAL);
      const c = await page.evaluate(chestOf(target.id));
      if (cursorAim) {
        const at = await page.evaluate(`(() => { const rt = ${RT}; const v = rt.player.camera.position.clone().set(${c.join(',')}).project(rt.player.camera);
          return { x: (v.x + 1) / 2 * innerWidth, y: (1 - v.y) / 2 * innerHeight }; })()`);
        await mouse(page, 'mouseMoved', at.x, at.y, { buttons: 0 });
        await page.evaluate(frames(3));
        await click(page, at.x, at.y);
      } else {
        await page.evaluate(`(() => { const p = ${RT}.player; const eye = p.camera.getWorldPosition(p.camera.position.clone());
          const dx = ${c[0]} - eye.x; const dy = ${c[1]} - eye.y; const dz = ${c[2]} - eye.z;
          p.yaw = Math.atan2(-dx, -dz); p.pitch = Math.atan2(dy, Math.hypot(dx, dz)); })()`);
        await page.evaluate(frames(3));
        await click(page);
      }
      await page.sleep(350);
      const now = (await health()).hp;
      if (now !== trail.at(-1)) trail.push(now);
    }
    need(trail.at(-1) <= 0, `${target.name} was not killed: health ${trail.join(' -> ')}`);
    await page.waitFor(`${RT}._enemyPlay.list().find((e) => e.actorId === ${JSON.stringify(target.id)}).ragdolled`, { timeoutMs: 15000, label: 'ragdoll' });
    await page.sleep(1500);
    await shot('ragdoll');
    return { enemy: target.name, health: trail };
  });

  await check('player death', async () => {
    const living = (await page.evaluate(ENEMIES)).filter((e) => !e.ragdolled);
    for (const enemy of living) {
      if (await page.evaluate(placeNear(enemy.id, 4))) break;
    }
    await page.waitFor(`${RT}._playerDead === true`, { timeoutMs: 90000, label: 'player death' });
    await page.sleep(600);
    need(await page.evaluate(`document.body.innerText.includes('You Died')`), 'no death message on screen');
    await shot('dead');
  });

  await check('restart', async () => {
    await key(page, 'Enter', true);
    await key(page, 'Enter', false);
    await page.waitFor(`${RT}._playerDead === false && ${RT}._restartPending === false && ${RT}._enemyPlay.list().length > 0`, { timeoutMs: 120000, intervalMs: 100, label: 'restart' });
    await page.evaluate(PAUSE_AI);
    const a = await page.evaluate(STATE);
    const enemies = await page.evaluate(ENEMIES);
    need(a.hp > 0, 'player restarted with no health');
    need(enemies.every((e) => !e.ragdolled), 'enemies were not reset');
    await click(page);
    const distance = (s) => Math.hypot(s.x - a.x, s.z - a.z);
    let b = await holdUntil(page, 'KeyW', (s) => distance(s) >= 0.3, 4000);
    if (distance(b) < 0.3) b = await holdUntil(page, 'KeyS', (s) => distance(s) >= 0.3, 4000);
    need(distance(b) >= 0.3, 'player cannot move after restart');
    return { health: a.hp, enemies: enemies.length };
  });

  await check('no errors, missing files or editor requests', async () => {
    const errors = page.consoleLog.filter((c) => c.type === 'error' || c.type === 'assert').map((c) => c.text);
    const requests = await page.evaluate(`performance.getEntriesByType('resource').map((e) => e.name)`);
    const base = new URL(origin).origin;
    const problems = [
      ...errors,
      ...page.exceptions.map((e) => e.text),
      ...page.failedRequests.map((f) => `HTTP ${f.status} ${f.url}`),
      ...requests.filter((u) => new URL(u).origin !== base).map((u) => `left the package: ${u}`),
      ...requests.filter((u) => new URL(u).pathname.startsWith('/api/')).map((u) => `dev API request: ${u}`),
    ];
    const frameError = await page.evaluate(`${RT}._frameErrorMessage || null`);
    if (frameError) problems.push(`frame error: ${frameError}`);
    need(!problems.length, problems.slice(0, 5).join(' | '));
    return { requests: requests.length, files: new Set(requests).size };
  });
}

async function main() {
  const startedAt = Date.now();
  fs.rmSync(OUT, { recursive: true, force: true });
  fs.mkdirSync(OUT, { recursive: true });
  const browserPath = findBrowser();
  if (!browserPath) throw new Error('No Chromium-family browser found. Install Chrome or Edge, or set CHROME_PATH.');
  const software = !flag('gpu');
  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'bb-package-smoke-'));
  const report = { ok: false, software, levels: [] };
  try {
    let built = flag('skip-build');
    if (!built) {
      console.log('building the player…');
      await runViteProductionBuild(ROOT);
      built = true;
    }
    for (const level of LEVELS) {
      const record = { level, checks: [] };
      report.levels.push(record);
      console.log(`\n${level}`);
      let browser = null;
      let server = null;
      try {
        const out = path.join(work, level);
        const written = await runPackageGameJob({
          root: ROOT, outDir: out, assetsDir: path.join(ROOT, 'public', 'assets'), entries: [level], runBuild: async () => {},
        });
        record.package = { files: written.files, bytes: written.bytes, warnings: written.warnings };
        console.log(`  PASS  package  (${written.files} files, ${(written.bytes / 1048576).toFixed(1)} MB)`);
        const { startPlayServer } = await import(pathToFileURL(path.join(out, 'play-server.mjs')).href);
        const served = await startPlayServer({ root: out, port: 0 });
        server = served.server;
        // A fresh browser per level: one level's rendering backlog must not slow the next one's load.
        browser = await launchBrowser({ browserPath, flags: software ? SOFTWARE_WEBGL_FLAGS : GPU_FLAGS, ...VIEW });
        const page = await browser.newPage();
        await page.onEvaluateOnNewDocument(INIT);
        await page.send('Emulation.setDeviceMetricsOverride', { ...VIEW, deviceScaleFactor: 1, mobile: false });
        await playLevel(page, served.origin, level, record);
      } catch (err) {
        record.error = err.message;
        if (!record.checks.some((c) => !c.ok)) console.log(`  FAIL  ${err.message}`);
      } finally {
        await browser?.close();
        server?.closeAllConnections();
        server?.close();
      }
    }
  } finally {
    if (flag('keep')) console.log(`\npackages kept in ${work}`);
    else fs.rmSync(work, { recursive: true, force: true, maxRetries: 3 });
  }
  report.ok = report.levels.length > 0 && report.levels.every((l) => !l.error);
  report.durationMs = Date.now() - startedAt;
  fs.writeFileSync(path.join(OUT, 'report.json'), `${JSON.stringify(report, null, 2)}\n`);
  console.log(`\npackage smoke ${report.ok ? 'PASS' : 'FAIL'} · ${software ? 'software' : 'default GPU'} WebGL · ${(report.durationMs / 1000).toFixed(1)}s · report: ${path.relative(ROOT, path.join(OUT, 'report.json'))}`);
  process.exit(report.ok ? 0 : 1);
}

main().catch((err) => { console.error(err?.stack || err); process.exit(2); });
