/**
 * Characters / Animations dev APIs behind the real middleware: ids that could leave the data
 * folder are refused with INVALID_ID before anything is written, and non-local requests are
 * refused outright. The test snapshots the real data folders to prove nothing was created.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { startDevApi } from './helpers/devApiHarness.js';
import { charactersApiPlugin } from '../../vite-plugins/charactersApi.js';
import { animationsApiPlugin } from '../../vite-plugins/animationsApi.js';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..', '..');
const snapshot = async (dir) => {
  try {
    return (await fs.readdir(dir, { recursive: true })).sort();
  } catch {
    return [];
  }
};

const BAD_IDS = ['../escape', '..\\escape', 'a/b', '.hidden', 'a..b', 'C:evil', 'x'.repeat(121)];

describe.each([
  ['characters', charactersApiPlugin, '/api/characters', path.join(ROOT, 'public', 'characters')],
  ['animations', animationsApiPlugin, '/api/animations', path.join(ROOT, 'public', 'animations')],
])('%s dev API', (name, plugin, mount, dataDir) => {
  let api;
  beforeAll(async () => { api = await startDevApi(plugin()); });
  afterAll(async () => { await api.close(); });

  it('create refuses unsafe ids with INVALID_ID and writes nothing', async () => {
    const before = await snapshot(dataDir);
    for (const id of BAD_IDS) {
      const res = await api.request(`${mount}?action=create`, {
        method: 'POST',
        body: { id, name: 'X', meshAssetId: 'mesh_x' },
      });
      expect(res.status, id).toBe(400);
      expect(res.json.code, id).toBe('INVALID_ID');
    }
    expect(await snapshot(dataDir)).toEqual(before);
  });

  it('delete refuses unsafe ids and leaves the data folder untouched', async () => {
    const before = await snapshot(dataDir);
    for (const id of BAD_IDS) {
      const res = await api.request(`${mount}?action=delete`, { method: 'POST', body: { id } });
      expect(res.status, id).toBe(400);
      expect(res.json.code, id).toBe('INVALID_ID');
    }
    expect(await snapshot(dataDir)).toEqual(before);
  });

  it('refuses requests from another origin before reading the body', async () => {
    const res = await api.request(`${mount}?action=create`, {
      method: 'POST',
      body: { id: 'safe_id', name: 'X', meshAssetId: 'mesh_x' },
      headers: { Origin: 'https://evil.example' },
    });
    expect(res.status).toBe(403);
    expect(res.json.code).toBe('LOCALHOST_ONLY');
  });
});
