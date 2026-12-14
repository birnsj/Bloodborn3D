import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import fs from 'node:fs/promises';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { __testSetLevelsDir, levelFileApiPlugin } from '../../vite-plugins/levelFileApi.js';
import { isProtectedLevelName, renamedLevelFile } from '../assets/levelAssets.js';
import { levelAssetMenuItems, levelFileOfAsset } from '../editor/assets/useLevelAssetActions.js';

describe('level naming rules', () => {
  it('protects only the Academy starter folder', () => {
    expect(isProtectedLevelName('tutorials/empty.json')).toBe(true);
    expect(isProtectedLevelName('Tutorials/a/b.json')).toBe(true);
    expect(isProtectedLevelName('tutorials.json')).toBe(false);
    expect(isProtectedLevelName('mine/tutorials/x.json')).toBe(false);
    expect(isProtectedLevelName('test-room.json')).toBe(false);
  });

  it('renames within the same folder only', () => {
    expect(renamedLevelFile('a.json', 'b')).toBe('b.json');
    expect(renamedLevelFile('sub/a.json', 'b.json')).toBe('sub/b.json');
    expect(renamedLevelFile('a.json', '  ')).toBeNull();
  });
});

describe('level Content Browser menu', () => {
  const actions = { open: () => {}, rename: () => {}, remove: () => {} };
  const level = (file) => ({ kind: 'level', meta: { levelFile: file } });
  const byId = (items, id) => items.find((i) => i.id === id);

  it('reads the level file from asset meta', () => {
    expect(levelFileOfAsset(level('x.json'))).toBe('x.json');
    expect(levelFileOfAsset({})).toBe('');
  });

  it('enables open/rename/delete for an ordinary level', () => {
    const items = levelAssetMenuItems({ asset: level('x.json'), currentLevel: 'other.json', actions });
    expect(items.map((i) => i.disabled)).toEqual([false, false, false]);
    expect(byId(items, 'delete-level').danger).toBe(true);
  });

  it('blocks rename/delete (not open) of the level that is currently open', () => {
    const items = levelAssetMenuItems({ asset: level('x.json'), currentLevel: 'X.json', actions });
    expect(byId(items, 'open-level').disabled).toBe(false);
    expect(byId(items, 'rename-level').disabled).toBe(true);
    expect(byId(items, 'delete-level').disabled).toBe(true);
  });

  it('blocks everything for Academy starters', () => {
    const items = levelAssetMenuItems({ asset: level('tutorials/empty.json'), actions });
    expect(items.every((i) => i.disabled)).toBe(true);
  });

  it('blocks everything during Play', () => {
    const items = levelAssetMenuItems({ asset: level('x.json'), isPlay: true, actions });
    expect(items.every((i) => i.disabled)).toBe(true);
  });
});

describe('level file API rename/delete', () => {
  let dir;
  let settingsFile;
  let server;
  let base;

  beforeEach(async () => {
    dir = await fs.mkdtemp(path.join(os.tmpdir(), 'bb-levels-'));
    settingsFile = path.join(dir, '..', `${path.basename(dir)}-game-settings.json`);
    __testSetLevelsDir(dir, { settingsFile });
    await fs.mkdir(path.join(dir, 'tutorials'), { recursive: true });
    await fs.mkdir(path.join(dir, 'sub'), { recursive: true });
    for (const f of ['a.json', 'b.json', 'tutorials/empty.json', 'sub/c.json']) {
      await fs.writeFile(path.join(dir, f), '{}\n');
    }
    let handler = null;
    levelFileApiPlugin().configureServer({
      middlewares: { use: (_route, fn) => { handler = fn; } },
    });
    server = http.createServer((req, res) => handler(req, res, () => {}));
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    base = `http://127.0.0.1:${server.address().port}`;
  });

  afterEach(async () => {
    await new Promise((resolve) => server.close(resolve));
    __testSetLevelsDir(null);
    await fs.rm(dir, { recursive: true, force: true });
    await fs.rm(settingsFile, { force: true });
  });

  const startingMap = async () => JSON.parse(await fs.readFile(settingsFile, 'utf8')).startingMap;

  const exists = async (rel) => fs.access(path.join(dir, rel)).then(() => true, () => false);
  const call = (method, name, body) => fetch(`${base}/?name=${encodeURIComponent(name)}`, {
    method,
    ...(body ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {}),
  });

  it('renames a level in its own folder', async () => {
    const res = await call('PATCH', 'sub/c.json', { to: 'd' });
    expect(res.status).toBe(200);
    expect((await res.json()).name).toBe('sub/d.json');
    expect(await exists('sub/d.json')).toBe(true);
    expect(await exists('sub/c.json')).toBe(false);
  });

  it('refuses to overwrite an existing level or move to another folder', async () => {
    expect((await call('PATCH', 'a.json', { to: 'b' })).status).toBe(409);
    expect((await call('PATCH', 'a.json', { to: 'sub/x' })).status).toBe(400);
    expect(await exists('a.json')).toBe(true);
  });

  it('refuses to rename or delete Academy starters', async () => {
    expect((await call('PATCH', 'tutorials/empty.json', { to: 'x' })).status).toBe(403);
    expect((await call('DELETE', 'tutorials/empty.json')).status).toBe(403);
    expect(await exists('tutorials/empty.json')).toBe(true);
  });

  it('deletes a level and reports missing ones', async () => {
    expect((await call('DELETE', 'a.json')).status).toBe(200);
    expect(await exists('a.json')).toBe(false);
    expect((await call('DELETE', 'a.json')).status).toBe(404);
  });

  it('moves Game Settings Starting Map with a renamed level', async () => {
    await fs.writeFile(settingsFile, JSON.stringify({ schemaVersion: 1, startingMap: 'sub/c.json', defaultQuality: null }));
    expect((await call('PATCH', 'sub/c.json', { to: 'd' })).status).toBe(200);
    expect(await startingMap()).toBe('sub/d.json');
  });

  it('leaves the Starting Map alone when another level is renamed or deleted', async () => {
    await fs.writeFile(settingsFile, JSON.stringify({ schemaVersion: 1, startingMap: 'a.json', defaultQuality: null }));
    await call('PATCH', 'b.json', { to: 'bb' });
    await call('DELETE', 'sub/c.json');
    expect(await startingMap()).toBe('a.json');
  });

  it('clears the Starting Map when its level is deleted', async () => {
    await fs.writeFile(settingsFile, JSON.stringify({ schemaVersion: 1, startingMap: 'A.JSON', defaultQuality: 'high' }));
    expect((await call('DELETE', 'a.json')).status).toBe(200);
    expect(await startingMap()).toBeNull();
  });

  it('still renames when there is no Game Settings file', async () => {
    expect((await call('PATCH', 'a.json', { to: 'z' })).status).toBe(200);
  });

  it('rejects path traversal', async () => {
    expect((await call('DELETE', '../x.json')).status).toBe(500);
    expect((await call('PATCH', '../x.json', { to: 'y' })).status).toBe(500);
  });
});
