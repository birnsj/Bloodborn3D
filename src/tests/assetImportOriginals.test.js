import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {
  __testResetAssetRoots,
  __testSetAssetRoots,
  importMeshBuffer,
  importTextureBuffer,
  replaceTextureBuffer,
  storeMeshSourceOriginal,
} from '../../vite-plugins/assetFileApi.js';

/** Minimal 1x1 PNG. */
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);

function tinyGlb() {
  const buf = Buffer.alloc(20);
  buf.write('glTF', 0);
  buf.writeUInt32LE(2, 4);
  buf.writeUInt32LE(20, 8);
  return buf;
}

const exists = (p) => fs.stat(p).then(() => true, () => false);

/**
 * An originals/ copy of a texture or GLB is byte-identical to the working file, so writing it only
 * doubles repo size (measured 2026-11-29: 297 MB of identical pairs). Only a real foreign-format
 * source (FBX, OBJ, ...) is worth keeping next to the converted GLB.
 */
describe('asset import does not write duplicate originals', () => {
  let dir;

  beforeEach(async () => {
    dir = await fs.mkdtemp(path.join(os.tmpdir(), 'bb-originals-'));
    __testSetAssetRoots(dir);
  });

  afterEach(async () => {
    __testResetAssetRoots();
    await fs.rm(dir, { recursive: true, force: true });
  });

  it('texture import writes only the working file', async () => {
    const { asset } = await importTextureBuffer(PNG, 'wall.png', { name: 'Wall' });
    expect(await exists(path.join(dir, asset.path))).toBe(true);
    expect(await exists(path.join(dir, 'textures', 'originals'))).toBe(false);
  });

  it('texture replace updates the file without creating originals', async () => {
    const { asset } = await importTextureBuffer(PNG, 'wall.png', { name: 'Wall' });
    const next = Buffer.concat([PNG, Buffer.from([0])]);
    const result = await replaceTextureBuffer(asset.id, next);
    expect(result.asset.meta.bytes).toBe(next.length);
    expect((await fs.readFile(path.join(dir, asset.path))).equals(next)).toBe(true);
    expect(await exists(path.join(dir, 'textures', 'originals'))).toBe(false);
  });

  it('GLB import writes only the working file', async () => {
    const { asset } = await importMeshBuffer(tinyGlb(), { originalName: 'prop.glb', name: 'Prop' });
    expect(await exists(path.join(dir, asset.path))).toBe(true);
    expect(await exists(path.join(dir, 'meshes', 'originals'))).toBe(false);
  });

  it('still preserves a foreign-format mesh source on request', async () => {
    const { asset } = await importMeshBuffer(tinyGlb(), { originalName: 'prop.glb', name: 'Prop' });
    const source = Buffer.from('fake fbx bytes');
    const result = await storeMeshSourceOriginal(asset.id, source, '.fbx');
    expect(result.sourceOriginalPath).toBe(`Project Content/Meshes/originals/${asset.id}.fbx`);
    expect((await fs.readFile(path.join(dir, result.sourceOriginalPath))).equals(source)).toBe(true);
  });
});
