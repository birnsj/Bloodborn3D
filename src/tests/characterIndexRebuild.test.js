/**
 * Characters / animations library index recovery when index.json is missing
 * or emptied while per-id docs remain on disk.
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createCharacterDoc } from '../characters/characterSchema.js';
import { createAnimationClipDoc } from '../animation/animationClipSchema.js';
import { atomicWriteJson } from '../../vite-plugins/fsSafety.js';
import { rebuildCharacterIndexFromFiles } from '../../vite-plugins/charactersApi.js';
import { rebuildAnimationIndexFromFiles } from '../../vite-plugins/animationsApi.js';

describe('character / animation index rebuild', () => {
  it('rebuildCharacterIndexFromFiles lists docs when index.json is absent', async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'bb-char-idx-'));
    const a = createCharacterDoc({
      id: 'char_rebuild_a',
      name: 'Rebuild A',
      meshAssetId: 'mesh_a',
    });
    const b = createCharacterDoc({
      id: 'char_rebuild_b',
      name: 'Rebuild B',
      meshAssetId: 'mesh_b',
    });
    expect(a && b).toBeTruthy();
    await atomicWriteJson(path.join(dir, `${a.id}.json`), a);
    await atomicWriteJson(path.join(dir, `${b.id}.json`), b);

    const index = await rebuildCharacterIndexFromFiles(null, dir);
    expect(index.characters.map((c) => c.id).sort()).toEqual(['char_rebuild_a', 'char_rebuild_b']);
    expect(index.characters.every((c) => c.meshAssetId)).toBe(true);

    await fs.rm(dir, { recursive: true, force: true });
  });

  it('rebuildAnimationIndexFromFiles lists clip docs when index.json is absent', async () => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'bb-anim-idx-'));
    const clip = createAnimationClipDoc({
      id: 'anim_rebuild_x',
      name: 'Rebuild Clip',
      duration: 1,
      tracks: [{
        path: 'Hips.position',
        valueType: 'vector3',
        times: [0, 1],
        values: [0, 1, 0, 0, 1.1, 0],
      }],
    });
    expect(clip).toBeTruthy();
    await atomicWriteJson(path.join(dir, `${clip.id}.json`), clip);

    const index = await rebuildAnimationIndexFromFiles(null, dir);
    expect(index.animations.map((a) => a.id)).toEqual(['anim_rebuild_x']);

    await fs.rm(dir, { recursive: true, force: true });
  });
});
