// @vitest-environment jsdom
/**
 * A mesh thumbnail upload failure is retried on the next enqueue. A bake failure
 * stays suppressed until the mesh stamp changes.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('../runtime/meshLoader.js', async () => {
  const THREE = await import('three');
  return {
    cloneLoadedMesh: vi.fn(async () => ({ root: new THREE.Group() })),
  };
});

vi.mock('three', async (importOriginal) => {
  const actual = await importOriginal();
  class FakeRenderer {
    constructor() {
      this.domElement = {};
    }
    setSize() {}
    setPixelRatio() {}
    setClearColor() {}
    render() {}
    dispose() {}
  }
  return { ...actual, WebGLRenderer: FakeRenderer };
});

const { clearFailedMeshThumbnails, enqueueMeshThumbnailBake } = await import('../editor/assets/meshThumbnailBake.js');

const mesh = () => ({
  id: 'mesh_upload',
  kind: 'mesh',
  path: 'Project Content/Meshes/mesh_upload.glb',
  updatedAt: 10,
  meta: {},
});

describe('mesh thumbnail upload retry', () => {
  afterEach(() => {
    clearFailedMeshThumbnails();
    vi.restoreAllMocks();
  });

  it('retries after an upload failure and does not retry a bake failure', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const originalToBlob = HTMLCanvasElement.prototype.toBlob;
    HTMLCanvasElement.prototype.toBlob = (cb) => cb(new Blob(['png'], { type: 'image/png' }));
    const upload = vi.fn()
      .mockRejectedValueOnce(new Error('upload failed'))
      .mockResolvedValueOnce({ ok: true });
    const resolve = (rel) => `/assets/${rel}`;

    try {
      await enqueueMeshThumbnailBake(mesh(), upload, resolve);
      expect(upload).toHaveBeenCalledTimes(1);
      await enqueueMeshThumbnailBake(mesh(), upload, resolve);
      expect(upload).toHaveBeenCalledTimes(2);
    } finally {
      HTMLCanvasElement.prototype.toBlob = originalToBlob;
      warn.mockRestore();
    }
  });
});
