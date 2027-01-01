#!/usr/bin/env node
/**
 * Software (non-GPU) browser entry smoke for CI.
 *
 * This does **not** initialize WebGL, exercise Play/Stop, or prove lensflare pixels.
 * It only checks that the Vite production build's HTML shells and player entry resolve
 * and mention the canvas / player boot surface. Hardware GPU checks live in
 * `public/dev/browserSmokeAcceptance.js` (run in a real browser against `npm run dev`).
 *
 * Usage (after `npm run build`):
 *   node scripts/software-browser-smoke.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(ROOT, 'dist');

function fail(msg) {
  console.error(`software-browser-smoke FAIL: ${msg}`);
  process.exit(1);
}

function read(rel) {
  const abs = path.join(DIST, rel);
  if (!fs.existsSync(abs)) fail(`missing ${rel}`);
  return fs.readFileSync(abs, 'utf8');
}

if (!fs.existsSync(DIST)) {
  fail('dist/ missing — run `npm run build` first');
}

const indexHtml = read('index.html');
const playerHtml = read('player.html');
const playWindowHtml = read('play-window.html');

for (const [name, html] of [
  ['index.html', indexHtml],
  ['player.html', playerHtml],
  ['play-window.html', playWindowHtml],
]) {
  if (!/<script/i.test(html)) fail(`${name} has no script tags`);
}

if (!/player/i.test(playerHtml)) fail('player.html does not mention player boot');
// Built player shell must leave a place for the runtime canvas (injected at runtime).
if (!/id=["']app["']|bloodbound|player/i.test(playerHtml)) {
  fail('player.html missing expected app/player mount markers');
}

const playerAssets = fs.readdirSync(path.join(DIST, 'assets'))
  .filter((n) => n.startsWith('player-') && n.endsWith('.js'));
if (!playerAssets.length) fail('no player-*.js chunk in dist/assets');

const startPlayerAssets = fs.readdirSync(path.join(DIST, 'assets'))
  .filter((n) => (
    n.startsWith('startPlayer-')
    || n.startsWith('playerBootOverlay-')
    || n.startsWith('shared~player~playWindow-')
  ) && n.endsWith('.js'));
if (!startPlayerAssets.length) fail('no startPlayer or player boot chunk in dist/assets');

const lensflareLevel = path.join(
  ROOT,
  'public/assets/Engine Content/Levels/acceptance-lensflare-asset-id.json',
);
if (!fs.existsSync(lensflareLevel)) {
  fail('acceptance-lensflare-asset-id.json missing from public assets');
}
const flareLevel = JSON.parse(fs.readFileSync(lensflareLevel, 'utf8'));
const light = flareLevel.actors
  ?.flatMap((a) => a.components || [])
  .find((c) => c.type === 'Light' && c.lensflareAssetId);
if (!light?.lensflareEnabled || light.lensflareElements?.length) {
  fail('lensflare acceptance level must enable lensflareAssetId with empty baked elements');
}

console.log(JSON.stringify({
  ok: true,
  kind: 'software',
  note: 'No WebGL / Play / GPU validation performed',
  checked: ['index.html', 'player.html', 'play-window.html', 'player chunk', 'player boot chunk', 'lensflare acceptance level'],
}, null, 2));
