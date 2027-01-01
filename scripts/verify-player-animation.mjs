#!/usr/bin/env node
/**
 * Software-WebGL check of player Character locomotion animation (Phase 7).
 *
 * Temporarily binds the lighthouse-keeper Character (which already has run / jump clips)
 * to the ragdoll-test-room Player Start in third person, starts the standalone player,
 * drives physics velocity and asserts the animator state, then restores every patched file.
 * Also checks NPC clip + ragdoll still work, and that repeated dispose of the player session
 * does not leave a live animator. Software WebGL only — not a GPU check.
 *
 *   node scripts/verify-player-animation.mjs [--url http://127.0.0.1:5173]
 *   node scripts/verify-player-animation.mjs --package dist-game
 */
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { findBrowser, launchBrowser, SOFTWARE_WEBGL_FLAGS } from './lib/cdpBrowser.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CHAR_ID = 'char_5168eabbe8e0';
const CHAR_PATH = path.join(ROOT, 'public', 'characters', `${CHAR_ID}.json`);
const LEVEL_PATH = path.join(ROOT, 'public', 'assets', 'Project Content', 'Levels', 'ragdoll-test-room.json');
const args = process.argv.slice(2);
const opt = (n) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : null; };
const packageDir = opt('--package');

const backups = [];
function patchJson(file, mutate) {
  const before = fs.readFileSync(file, 'utf8');
  backups.push({ file, before });
  const data = JSON.parse(before);
  mutate(data);
  fs.writeFileSync(file, `${JSON.stringify(data, null, 2)}\n`);
}
function restoreAll() {
  for (const { file, before } of backups.reverse()) fs.writeFileSync(file, before);
  backups.length = 0;
}

async function freePort() {
  return new Promise((resolve, reject) => {
    const s = net.createServer();
    s.listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => resolve(port)); });
    s.on('error', reject);
  });
}

async function startVite() {
  const port = await freePort();
  const child = spawn(process.execPath, [path.join(ROOT, 'node_modules', 'vite', 'bin', 'vite.js'), '--port', String(port), '--host', '127.0.0.1', '--strictPort'], {
    cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'],
  });
  let log = '';
  child.stdout.on('data', (d) => { log += d; });
  child.stderr.on('data', (d) => { log += d; });
  const base = `http://127.0.0.1:${port}`;
  const deadline = Date.now() + 60000;
  while (Date.now() < deadline) {
    if (child.exitCode != null) throw new Error(`vite exited: ${log.slice(-500)}`);
    try { if ((await fetch(`${base}/`)).ok) return { base, child }; } catch { /* wait */ }
    await new Promise((r) => setTimeout(r, 200));
  }
  child.kill();
  throw new Error('vite did not start');
}

function serveStatic(dir) {
  const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.wasm': 'application/wasm', '.png': 'image/png', '.glb': 'model/gltf-binary' };
  const server = http.createServer((req, res) => {
    let rel = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (rel.endsWith('/')) rel += 'index.html';
    const file = path.normalize(path.join(dir, rel));
    if (!(file.startsWith(dir + path.sep) && fs.existsSync(file) && fs.statSync(file).isFile())) {
      res.statusCode = 404; res.end('not found'); return;
    }
    res.setHeader('Content-Type', MIME[path.extname(file).toLowerCase()] || 'application/octet-stream');
    fs.createReadStream(file).pipe(res);
  });
  return new Promise((r) => server.listen(0, '127.0.0.1', () => r({ server, origin: `http://127.0.0.1:${server.address().port}` })));
}

const results = [];
function pass(name, detail = {}) { results.push({ name, ok: true, ...detail }); console.log(`PASS  ${name}`); }
function fail(name, error) { results.push({ name, ok: false, error: String(error) }); console.log(`FAIL  ${name}\n      ${error}`); }

async function runAgainst(origin, label) {
  const browser = await launchBrowser({ browserPath: findBrowser(), flags: SOFTWARE_WEBGL_FLAGS });
  const page = await browser.newPage();
  try {
    await page.navigate(`${origin}/player.html?level=ragdoll-test-room`);
    await page.waitFor('!!window.__bbPlayer && window.__bbPlayer.sceneView.renderer.info.render.frame > 5', { label: 'player boots', timeoutMs: 90000 });
    // Mesh + animator + NPCs all load after the first frames (fire-and-forget).
    // Prefer the public getters; fall back to the pawn field if a build has mangled method names.
    await page.waitFor('!!(window.__bbPlayer?.playerPawn?.getCharacterMesh?.() || window.__bbPlayer?.playerPawn?._characterMesh)', { label: 'Character mesh on pawn', timeoutMs: 90000 });
    await page.waitFor('!!(window.__bbPlayer?.getPlayerAnimationDebug?.()?.clips?.length || window.__bbPlayer?._playerAnim?.getDebug?.()?.clips?.length)', { label: 'player animator', timeoutMs: 90000 });
    await page.waitFor('(window.__bbPlayer?._npcPlay?.list?.() || []).length > 0', { label: 'NPCs spawned', timeoutMs: 60000 });
    const boot = await page.evaluate(`(() => {
      const rt = window.__bbPlayer;
      const status = document.getElementById('status');
      return {
        level: window.__bbPlayerLevel,
        controller: rt.player?.constructor?.name || null,
        hasMesh: !!(rt.playerPawn?.getCharacterMesh?.() || rt.playerPawn?._characterMesh),
        anim: rt.getPlayerAnimationDebug?.() || rt._playerAnim?.getDebug?.() || null,
        statusError: status?.dataset?.error === 'true' ? status.textContent : null,
        npcCount: rt._npcPlay?.list?.()?.length ?? null,
        characterId: rt.playerPawn ? 'bound' : null,
      };
    })()`);
    if (boot.statusError) throw new Error(`boot error: ${boot.statusError}`);
    if (!boot.hasMesh) throw new Error(`no Character mesh on the pawn (${JSON.stringify(boot)})`);
    if (!boot.anim || !boot.anim.clips?.length) throw new Error(`player animator did not start (${JSON.stringify(boot)})`);
    pass(`${label}: boot with mesh + animator`, boot);

    // The player holds the game until Start. Release it without removing the screen: headless
    // software WebGL stops delivering frames once the bare canvas is composited.
    await page.evaluate(`window.__bbPlayer.setStartHold(false)`);

    // Idle at rest.
    await page.sleep(400);
    const animState = `(() => window.__bbPlayer.getPlayerAnimationDebug?.()?.state ?? window.__bbPlayer._playerAnim?.getDebug?.()?.state ?? null)()`;
    let state = await page.evaluate(animState);
    if (state !== 'idle' && state !== null) throw new Error(`expected idle/null at rest, got ${state}`);
    pass(`${label}: idle at rest`, { state });

    // Hold W through the controller input (the frame loop owns velocity; writing linvel is overwritten).
    await page.evaluate(`window.__bbPlayer.player.input.keys.add('KeyW')`);
    for (let i = 0; i < 30; i += 1) await page.sleep(50);
    const moving = await page.evaluate(`(() => {
      const v = window.__bbPlayer.physics.playerBody.linvel();
      const state = window.__bbPlayer.getPlayerAnimationDebug?.()?.state ?? window.__bbPlayer._playerAnim?.getDebug?.()?.state ?? null;
      return { state, speed: Math.hypot(v.x, v.z) };
    })()`);
    if (moving.state !== 'run') throw new Error(`expected run while moving fast, got ${JSON.stringify(moving)}`);
    pass(`${label}: run while moving`, moving);

    // Stop → idle.
    await page.evaluate(`window.__bbPlayer.player.input.keys.delete('KeyW')`);
    for (let i = 0; i < 30; i += 1) await page.sleep(50);
    state = await page.evaluate(animState);
    if (state !== 'idle' && state !== null) throw new Error(`expected idle after stop, got ${state}`);
    pass(`${label}: idle after stop`, { state });

    // NPCs still animate / ragdoll.
    const npc = await page.evaluate(`(() => {
      const list = window.__bbPlayer._npcPlay?.list?.() || [];
      const standing = list.filter((n) => !n.ragdolled).length;
      return { total: list.length, standing };
    })()`);
    if (!(npc.total >= 1 && npc.standing >= 1)) throw new Error(`NPCs missing: ${JSON.stringify(npc)}`);
    pass(`${label}: NPCs present`, npc);

    const fired = await page.evaluate(`(async () => {
      const rt = window.__bbPlayer;
      const cam = rt.player?.camera || rt.playerPawn?.camera;
      return rt._npcPlay.fire(cam, { force: 0.8 });
    })()`);
    if (!fired) throw new Error('NPC fire/ragdoll returned false');
    await page.sleep(500);
    const afterFire = await page.evaluate(`(window.__bbPlayer._npcPlay?.list?.() || []).filter((n) => n.ragdolled).length`);
    if (!(afterFire >= 1)) throw new Error('no NPC went ragdoll');
    pass(`${label}: NPC ragdoll`, { ragdolled: afterFire });

    const reset = await page.evaluate(`window.__bbPlayer._npcPlay.resetAll()`);
    if (!(reset >= 1)) throw new Error(`resetAll remounted ${reset}`);
    pass(`${label}: NPC reset`, { remounted: reset });

    // Dispose the Play session twice: the animator must go and a second dispose must be safe.
    const dispose = await page.evaluate(`(() => {
      const rt = window.__bbPlayer;
      rt._disposePlayerSession();
      const after = rt.getPlayerAnimationDebug?.() || null;
      rt._disposePlayerSession(); // idempotent / empty session
      return { after, hasPlayer: !!rt.player, hasPawn: !!rt.playerPawn };
    })()`);
    if (dispose.after !== null || dispose.hasPlayer || dispose.hasPawn) {
      throw new Error(`session not clean after dispose: ${JSON.stringify(dispose)}`);
    }
    pass(`${label}: Play session dispose clears animator`, dispose);

    const failures = page.failedRequests.filter((f) => !/favicon/.test(f.url));
    const errors = page.consoleLog.filter((c) => c.type === 'error' && !/favicon|GL Driver Message/i.test(c.text));
    if (failures.length || errors.length || page.exceptions.length) {
      throw new Error(JSON.stringify({ failures, errors, exceptions: page.exceptions }));
    }
    pass(`${label}: no console / network errors`);
  } catch (err) {
    fail(`${label}: ${err.message || err}`, err.message || err);
  } finally {
    await browser.close();
  }
}

async function main() {
  // Bind the existing Character (run + jump clips) to the room's Player Start in third person.
  // Files are restored in `finally` so a crash cannot leave the project dirty.
  patchJson(CHAR_PATH, (doc) => {
    doc.play = { ...(doc.play || {}), controller: 'thirdPerson' };
    doc.settings = {
      ...(doc.settings || {}),
      defaultClip: doc.settings?.defaultClip ?? null,
      locomotion: {
        idleAnimationId: 'anim_8a2cae73dfc4', // no dedicated idle: looping run is an acceptable stand-in for the check
        runAnimationId: 'anim_8a2cae73dfc4',
        jumpAnimationId: 'anim_15061e69f8f0',
        runSpeedThreshold: 3,
        blendSeconds: 0.05,
      },
    };
  });
  patchJson(LEVEL_PATH, (level) => {
    const spawn = (level.actors || []).find((a) => (a.components || []).some((c) => c.type === 'PlayerSpawn'));
    const comp = spawn?.components?.find((c) => c.type === 'PlayerSpawn');
    if (!comp) throw new Error('PlayerSpawn missing on ragdoll-test-room');
    comp.characterId = CHAR_ID;
    level.play = { ...(level.play || {}), controller: 'thirdPerson' };
  });

  let vite = null;
  let pkg = null;
  try {
    if (packageDir) {
      // Package must include the temporarily referenced locomotion clips.
      const { spawnSync } = await import('node:child_process');
      const pack = spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'package-game.mjs'), '--entry', 'ragdoll-test-room', '--out', packageDir], { cwd: ROOT, encoding: 'utf8' });
      if (pack.status !== 0) throw new Error(`package:game failed:\n${pack.stdout}\n${pack.stderr}`);
      const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, packageDir, 'package-manifest.json'), 'utf8'));
      const shipped = manifest.files.map((f) => f.path);
      for (const need of [`characters/${CHAR_ID}.json`, 'animations/anim_8a2cae73dfc4.json', 'animations/anim_15061e69f8f0.json']) {
        if (!shipped.includes(need)) throw new Error(`package missing ${need}`);
      }
      pass('package ships Character + locomotion clips', { files: shipped.filter((p) => /character|animation/.test(p)).length });
      pkg = await serveStatic(path.join(ROOT, packageDir));
      await runAgainst(pkg.origin, 'packaged player');
    } else {
      const url = opt('--url');
      if (url) {
        await runAgainst(url.replace(/\/$/, ''), 'dev player');
      } else {
        vite = await startVite();
        await runAgainst(vite.base, 'dev player');
      }
    }
  } finally {
    restoreAll();
    try { vite?.child.kill(); } catch { /* */ }
    try { pkg?.server.close(); } catch { /* */ }
  }

  const out = path.join(ROOT, 'test-results', 'player-animation-verify.json');
  fs.mkdirSync(path.dirname(out), { recursive: true });
  const ok = results.every((r) => r.ok);
  fs.writeFileSync(out, `${JSON.stringify({ ok, hardwareGpuVerified: false, results }, null, 2)}\n`);
  console.log(`\nplayer animation verification ${ok ? 'PASS' : 'FAIL'} (software WebGL) · ${path.relative(ROOT, out)}`);
  process.exit(ok ? 0 : 1);
}

main().catch((err) => {
  try { restoreAll(); } catch { /* */ }
  console.error(err?.stack || err);
  process.exit(2);
});
