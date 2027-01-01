/**
 * Packaged-game launcher: Play.bat plus the local static server copied into every package.
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import {
  contentType,
  resolveRequestFile,
  startPlayServer,
} from '../../scripts/package-play/play-server.mjs';
import { PLAY_LAUNCHER_DIR, PLAY_LAUNCHER_FILES, writePackage } from '../../scripts/lib/gamePackage.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

function get(url) {
  return new Promise((resolve, reject) => {
    http.get(url, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => resolve({
        status: res.statusCode,
        type: res.headers['content-type'],
        body: Buffer.concat(chunks).toString('utf8'),
      }));
    }).on('error', reject);
  });
}

describe('package play launcher', () => {
  const servers = [];
  const temps = [];

  afterEach(async () => {
    while (servers.length) {
      const server = servers.pop();
      await new Promise((resolve) => server.close(resolve));
    }
    while (temps.length) fs.rmSync(temps.pop(), { recursive: true, force: true });
  });

  it('ships Play.bat and the local server in every package', () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bb-play-launch-'));
    temps.push(tmp);
    const publicDir = path.join(tmp, 'public');
    const dist = path.join(tmp, 'dist');
    const out = path.join(tmp, 'out');
    fs.mkdirSync(path.join(publicDir, 'assets'), { recursive: true });
    fs.mkdirSync(path.join(dist, 'assets'), { recursive: true });
    fs.writeFileSync(path.join(publicDir, 'assets', 'game-settings.json'), `${JSON.stringify({ schemaVersion: 1, startingMap: 'test-room.json', defaultQuality: null }, null, 2)}\n`);
    fs.writeFileSync(path.join(dist, 'player.html'), '<html>play</html>');
    fs.writeFileSync(path.join(dist, 'assets', 'player.js'), 'export {};');
    const manifest = writePackage({
      prepared: {
        plan: { files: [{ path: 'assets/game-settings.json', kind: 'settings', reason: 'runtime config', assetIds: [] }], registryIds: [], roots: [], counts: {}, warnings: [] },
        project: { registryRaw: { assets: [] } },
        buildFiles: ['assets/player.js'],
        dist,
        publicDir,
        packagedStartingMap: null,
      },
      out,
    });
    for (const file of PLAY_LAUNCHER_FILES) {
      const shipped = path.join(out, file.name);
      expect(fs.readFileSync(shipped)).toEqual(fs.readFileSync(path.join(PLAY_LAUNCHER_DIR, file.name)));
      expect(manifest.files.some((f) => f.path === file.name && f.kind === 'launcher')).toBe(true);
    }
    expect(manifest.hosting.includes('Play.bat')).toBe(true);
  });

  it('serves the package root and refuses paths outside it', async () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bb-play-serve-'));
    temps.push(tmp);
    const pkg = path.join(tmp, 'pkg');
    fs.mkdirSync(pkg);
    fs.writeFileSync(path.join(pkg, 'index.html'), '<html>start</html>');
    fs.writeFileSync(path.join(pkg, 'player.js'), 'export const ok = 1;');
    fs.writeFileSync(path.join(tmp, 'secret.txt'), 'nope');
    expect(resolveRequestFile(pkg, '/')).toBe(path.join(pkg, 'index.html'));
    expect(resolveRequestFile(pkg, '/../secret.txt')).toBeNull();
    expect(contentType('index.html')).toMatch(/text\/html/);
    expect(contentType('chunk.wasm')).toBe('application/wasm');

    const started = await startPlayServer({ root: pkg, port: 0, open: false });
    servers.push(started.server);
    const home = await get(started.origin);
    expect(home.status).toBe(200);
    expect(home.body).toContain('start');
    const js = await get(`${started.origin}player.js`);
    expect(js.status).toBe(200);
    expect(js.type).toMatch(/javascript/);
    const missing = await get(`${started.origin}missing.js`);
    expect(missing.status).toBe(404);
    const escaped = await get(`${started.origin}../secret.txt`);
    expect(escaped.status).toBe(404);
  });
});

describe('package play server process', () => {
  it('starts from the command line with --no-open', async () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bb-play-cli-'));
    const script = path.join(tmp, 'play-server.mjs');
    try {
      fs.writeFileSync(path.join(tmp, 'index.html'), '<html>cli</html>');
      fs.copyFileSync(path.join(ROOT, 'scripts', 'package-play', 'play-server.mjs'), script);
      const child = spawn(process.execPath, [script, '--port', '0', '--no-open'], {
        cwd: tmp,
        stdio: ['ignore', 'pipe', 'pipe'],
      });
      const output = await new Promise((resolve, reject) => {
        let text = '';
        const timer = setTimeout(() => {
          child.kill();
          reject(new Error(`play-server did not start: ${text}`));
        }, 8000);
        child.stdout.on('data', (chunk) => {
          text += chunk.toString('utf8');
          if (/Playing at http:\/\/127\.0\.0\.1:\d+\//.test(text)) {
            clearTimeout(timer);
            resolve(text);
          }
        });
        child.stderr.on('data', (chunk) => { text += chunk.toString('utf8'); });
        child.on('exit', (code) => {
          clearTimeout(timer);
          reject(new Error(`play-server exited ${code}: ${text}`));
        });
      });
      const origin = output.match(/Playing at (http:\/\/127\.0\.0\.1:\d+\/)/)[1];
      const home = await get(origin);
      expect(home.status).toBe(200);
      expect(home.body).toContain('cli');
      child.kill();
      await new Promise((resolve) => child.on('exit', resolve));
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });
});
