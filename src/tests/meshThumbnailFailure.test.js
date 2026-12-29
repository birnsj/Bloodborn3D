import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  clearFailedMeshThumbnails,
  enqueueMeshThumbnailBake,
  retryMeshThumbnailBake,
} from '../editor/assets/meshThumbnailBake.js';

const mesh = (updatedAt = 10) => ({
  id: 'mesh_broken',
  kind: 'mesh',
  path: 'Project Content/Meshes/mesh_broken.glb',
  updatedAt,
  meta: {},
});

describe('failed mesh thumbnail suppression', () => {
  afterEach(() => {
    clearFailedMeshThumbnails();
  });

  it('does not retry a failed bake until the asset stamp changes or it is retried', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const upload = vi.fn(async () => ({ ok: true }));
    const resolve = (rel) => `/assets/${rel}`;

    await enqueueMeshThumbnailBake(mesh(10), upload, resolve);
    expect(warn).toHaveBeenCalledTimes(1);

    await enqueueMeshThumbnailBake(mesh(10), upload, resolve);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(upload).not.toHaveBeenCalled();

    await enqueueMeshThumbnailBake(mesh(11), upload, resolve);
    expect(warn).toHaveBeenCalledTimes(2);

    await retryMeshThumbnailBake(mesh(11), upload, resolve);
    expect(warn).toHaveBeenCalledTimes(3);
    warn.mockRestore();
  });
});
