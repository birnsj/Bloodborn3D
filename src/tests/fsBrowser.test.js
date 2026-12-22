/**
 * React file / folder picker: disk listing, search, New folder, and localhost API.
 */
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { startDevApi } from './helpers/devApiHarness.js';
import { fsBrowserApiPlugin } from '../../vite-plugins/fsBrowserApi.js';
import {
  createBrowserFolder,
  listBrowserDir,
  listBrowserRoots,
  requireSafeFolderName,
  resolveBrowserPath,
} from '../../vite-plugins/fsBrowser.js';
import {
  isFsBrowserPickReady,
  pickFsPath,
  registerFsBrowserPick,
} from '../io/fsBrowserPick.js';

describe('fs browser listing', () => {
  let tmp = null;

  afterEach(async () => {
    if (tmp) await fs.rm(tmp, { recursive: true, force: true });
    tmp = null;
  });

  async function makeTree() {
    tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'bb-fs-browser-'));
    await fs.mkdir(path.join(tmp, 'Levels'));
    await fs.writeFile(path.join(tmp, 'hall.json'), '{}');
    await fs.writeFile(path.join(tmp, 'notes.txt'), 'x');
    await fs.writeFile(path.join(tmp, 'Levels', 'room.json'), '{}');
    return tmp;
  }

  it('lists This PC / Computer roots when the path is empty', async () => {
    const listing = await listBrowserDir({ path: '' });
    expect(listing.path).toBe('');
    expect(listing.parent).toBeNull();
    expect(listing.entries.length).toBeGreaterThan(0);
    expect(listing.entries.every((entry) => entry.kind === 'dir')).toBe(true);
    const roots = await listBrowserRoots();
    expect(roots.map((entry) => entry.path)).toEqual(listing.entries.map((entry) => entry.path));
  });

  it('lists folders before files and can filter the current folder', async () => {
    const dir = await makeTree();
    const all = await listBrowserDir({ path: dir });
    expect(all.entries.map((entry) => entry.name)).toEqual(['Levels', 'hall.json', 'notes.txt']);
    const filtered = await listBrowserDir({ path: dir, query: 'hall' });
    expect(filtered.entries.map((entry) => entry.name)).toEqual(['hall.json']);
    const nested = await listBrowserDir({ path: path.join(dir, 'Levels') });
    expect(nested.entries.map((entry) => entry.name)).toEqual(['room.json']);
    expect(nested.parent).toBe(path.resolve(dir));
  });

  it('creates a folder and refuses unsafe names', async () => {
    const dir = await makeTree();
    const created = await createBrowserFolder({ parent: dir, name: 'New folder' });
    expect(created.path).toBe(path.join(dir, 'New folder'));
    expect((await fs.stat(created.path)).isDirectory()).toBe(true);
    expect(() => requireSafeFolderName('../escape')).toThrow(/not allowed/);
    expect(() => requireSafeFolderName('con')).toThrow(/not allowed/);
    await expect(createBrowserFolder({ parent: dir, name: 'New folder' })).rejects.toMatchObject({
      code: 'EXISTS',
    });
    await expect(createBrowserFolder({ parent: '', name: 'Nope' })).rejects.toMatchObject({
      code: 'INVALID_PARENT',
    });
  });

  it('resolves empty paths to This PC and rejects null bytes', () => {
    expect(resolveBrowserPath('')).toBe('');
    expect(resolveBrowserPath('  ')).toBe('');
    expect(() => resolveBrowserPath('a\0b')).toThrow(/Invalid path/);
  });
});

describe('fs browser localhost API', () => {
  let api;
  let tmp = null;

  beforeAll(async () => {
    api = await startDevApi(fsBrowserApiPlugin());
  });

  afterAll(async () => {
    await api.close();
  });

  afterEach(async () => {
    if (tmp) await fs.rm(tmp, { recursive: true, force: true });
    tmp = null;
  });

  it('lists, searches, and creates a folder', async () => {
    tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'bb-fs-api-'));
    await fs.writeFile(path.join(tmp, 'hall.json'), '{}');
    const listed = await api.request(`/api/fs-browser?action=list&path=${encodeURIComponent(tmp)}`);
    expect(listed.status).toBe(200);
    expect(listed.json.ok).toBe(true);
    expect(listed.json.entries.map((entry) => entry.name)).toContain('hall.json');

    const searched = await api.request(
      `/api/fs-browser?action=list&path=${encodeURIComponent(tmp)}&query=hall`,
    );
    expect(searched.json.entries.map((entry) => entry.name)).toEqual(['hall.json']);

    const created = await api.request('/api/fs-browser?action=mkdir', {
      method: 'POST',
      body: { parent: tmp, name: 'Maps' },
    });
    expect(created.status).toBe(200);
    expect(created.json.path).toBe(path.join(tmp, 'Maps'));
  });

  it('refuses non-local callers', async () => {
    const res = await api.request('/api/fs-browser?action=roots', {
      headers: { Origin: 'https://evil.example' },
    });
    expect(res.status).toBe(403);
    expect(res.json.code).toBe('LOCALHOST_ONLY');
  });
});

describe('fs browser pick bridge', () => {
  afterEach(() => {
    registerFsBrowserPick(null);
  });

  it('throws until the React host is registered', async () => {
    expect(isFsBrowserPickReady()).toBe(false);
    await expect(pickFsPath({ mode: 'folder' })).rejects.toMatchObject({
      code: 'FS_BROWSER_UNAVAILABLE',
    });
  });

  it('shares one in-flight pick', async () => {
    let started = 0;
    let release;
    const gate = new Promise((resolve) => { release = resolve; });
    registerFsBrowserPick(async () => {
      started += 1;
      await gate;
      return { cancelled: false, path: 'D:\\picked' };
    });
    const first = pickFsPath({ mode: 'folder' });
    const second = pickFsPath({ mode: 'folder' });
    release();
    expect(await first).toEqual({ cancelled: false, path: 'D:\\picked' });
    expect(await second).toEqual({ cancelled: false, path: 'D:\\picked' });
    expect(started).toBe(1);
  });
});
