import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import fs from 'node:fs/promises';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { readFileSync } from 'node:fs';
import { __testSetSkySceneDir, skySceneFileApiPlugin } from '../../vite-plugins/skySceneFileApi.js';

const SKY_LEVEL = JSON.parse(readFileSync(
  new URL('../../public/assets/Engine Content/Skyboxes/test-sky-ring.json', import.meta.url),
  'utf8',
));

describe('sky scene file API', () => {
  let dir;
  let server;
  let base;

  beforeEach(async () => {
    dir = await fs.mkdtemp(path.join(os.tmpdir(), 'bb-sky-'));
    __testSetSkySceneDir(dir);
    let handler = null;
    skySceneFileApiPlugin().configureServer({
      middlewares: { use: (_route, fn) => { handler = fn; } },
    });
    server = http.createServer((req, res) => handler(req, res, () => {}));
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    base = `http://127.0.0.1:${server.address().port}`;
  });

  afterEach(async () => {
    await new Promise((resolve) => server.close(resolve));
    __testSetSkySceneDir(null);
    await fs.rm(dir, { recursive: true, force: true });
  });

  const exists = (rel) => fs.access(path.join(dir, rel)).then(() => true, () => false);
  const call = (method, name, body) => fetch(`${base}/?name=${encodeURIComponent(name)}`, {
    method,
    ...(body ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {}),
  });

  it('saves a sky scene into the skyboxes folder and reads it back', async () => {
    const put = await call('PUT', 'city-sky', SKY_LEVEL);
    expect(put.status).toBe(200);
    expect(await exists('city-sky.json')).toBe(true);
    const get = await call('GET', 'city-sky');
    expect(get.status).toBe(200);
    expect(await get.json()).toEqual(SKY_LEVEL);
  });

  it('refuses a sky scene that holds a Skybox actor and writes nothing', async () => {
    const withSkybox = structuredClone(SKY_LEVEL);
    withSkybox.actors.push({
      id: 'actor_nested_skybox',
      name: 'Skybox',
      transform: { position: { x: 0, y: 0, z: 0 }, rotation: { x: 0, y: 0, z: 0 }, scale: { x: 1, y: 1, z: 1 } },
      tags: ['environment', 'skybox'],
      components: [{ id: 'comp_nested', type: 'Environment', enabled: true, envType: 'skybox', skyboxAssetId: 'sky_day' }],
    });
    const res = await call('PUT', 'nested-sky', withSkybox);
    expect(res.status).toBe(422);
    expect((await res.json()).error).toMatch(/Skybox actor/);
    expect(await exists('nested-sky.json')).toBe(false);
  });

  it('answers 404 for a sky scene that does not exist', async () => {
    const res = await call('GET', 'missing-sky');
    expect(res.status).toBe(404);
  });

  // The skyboxes folder also holds Skybox asset definitions (`type: "skybox"`, no actors).
  const SKYBOX_DEFINITION = { schemaVersion: 1, type: 'skybox', id: 'sky_studio_hdr', name: 'Studio HDR' };

  it('does not read a Skybox asset definition as a sky scene', async () => {
    await fs.writeFile(path.join(dir, 'sky_studio_hdr.json'), JSON.stringify(SKYBOX_DEFINITION));
    const res = await call('GET', 'sky_studio_hdr');
    expect(res.status).toBe(409);
    expect((await res.json()).code).toBe('NOT_A_SKY_SCENE');
  });

  it('never overwrites a Skybox asset definition that shares the sky scene name', async () => {
    await fs.writeFile(path.join(dir, 'sky_studio_hdr.json'), JSON.stringify(SKYBOX_DEFINITION));
    const res = await call('PUT', 'sky_studio_hdr', SKY_LEVEL);
    expect(res.status).toBe(409);
    expect((await res.json()).code).toBe('NOT_A_SKY_SCENE');
    const kept = JSON.parse(await fs.readFile(path.join(dir, 'sky_studio_hdr.json'), 'utf8'));
    expect(kept).toEqual(SKYBOX_DEFINITION);
  });

  it('refuses names that are not a single safe part, before touching disk', async () => {
    for (const bad of ['../escape', 'a/b', 'name.json', '']) {
      const res = await call('PUT', bad, SKY_LEVEL);
      expect(res.status).toBe(400);
    }
    expect(await exists('../escape.json')).toBe(false);
  });

  it('lists sky scene files and skips Skybox asset definitions', async () => {
    await call('PUT', 'city-sky', SKY_LEVEL);
    await call('PUT', 'harbor', SKY_LEVEL);
    await fs.writeFile(
      path.join(dir, 'sky_studio_hdr.json'),
      JSON.stringify(SKYBOX_DEFINITION),
    );
    const res = await fetch(`${base}/`);
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.ok).toBe(true);
    expect(data.scenes.map((s) => s.name)).toEqual(['city-sky', 'harbor']);
  });

  it('copies a sky scene onto a new owned name', async () => {
    await call('PUT', 'sky_src-scene', SKY_LEVEL);
    const res = await fetch(`${base}/`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: 'sky_src-scene', to: 'sky_copy-scene' }),
    });
    expect(res.status).toBe(200);
    expect(await exists('sky_copy-scene.json')).toBe(true);
    const copied = JSON.parse(await fs.readFile(path.join(dir, 'sky_copy-scene.json'), 'utf8'));
    expect(copied.name).toBe('sky_copy-scene');
  });

  it('deletes a sky scene file', async () => {
    await call('PUT', 'city-sky', SKY_LEVEL);
    const res = await fetch(`${base}/?name=city-sky`, { method: 'DELETE' });
    expect(res.status).toBe(200);
    expect(await exists('city-sky.json')).toBe(false);
  });
});
