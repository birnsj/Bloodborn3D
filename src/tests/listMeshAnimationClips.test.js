import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../runtime/meshLoader.js', () => ({
  loadGltfScene: vi.fn(),
}));

import { loadGltfScene } from '../runtime/meshLoader.js';
import { listMeshAnimationClips } from '../editor/characters/listMeshAnimationClips.js';

describe('listMeshAnimationClips', () => {
  beforeEach(() => {
    loadGltfScene.mockReset();
  });

  it('returns empty when url is missing', async () => {
    expect(await listMeshAnimationClips(null)).toEqual([]);
    expect(loadGltfScene).not.toHaveBeenCalled();
  });

  it('maps GLB animation clips to name + duration', async () => {
    loadGltfScene.mockResolvedValue({
      animations: [
        { name: 'Armature|clip0|baselayer', duration: 1.25 },
        { name: '', duration: 0.5 },
      ],
    });
    const clips = await listMeshAnimationClips('/assets/meshes/keeper.glb');
    expect(loadGltfScene).toHaveBeenCalledWith('/assets/meshes/keeper.glb');
    expect(clips).toEqual([
      { name: 'Armature|clip0|baselayer', duration: 1.25 },
      { name: 'clip_1', duration: 0.5 },
    ]);
  });
});
