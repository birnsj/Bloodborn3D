/**
 * Cache leftovers after an asset path change. Loaders are scripted so this
 * stays a Node test; textures are dropped and meshes follow the file.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const loaders = vi.hoisted(() => ({
  textureCalls: [],
  gltfCalls: [],
}));

vi.mock('three', async (importOriginal) => {
  const actual = await importOriginal();
  class ScriptedTextureLoader {
    load(url, onLoad, _onProgress, onError) {
      loaders.textureCalls.push(url);
      queueMicrotask(() => {
        if (url.includes('missing')) onError(new Error('network'));
        else onLoad({ isTexture: true, url, dispose() { this.disposed = true; } });
      });
    }
  }
  return { ...actual, TextureLoader: ScriptedTextureLoader };
});

vi.mock('three/addons/loaders/GLTFLoader.js', async () => {
  const THREE = await import('three');
  class ScriptedGLTFLoader {
    load(url, onLoad, _onProgress, onError) {
      loaders.gltfCalls.push(url);
      queueMicrotask(() => {
        if (url.includes('missing')) onError(new Error('network'));
        else {
          const scene = new THREE.Group();
          scene.add(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial()));
          onLoad({ scene, animations: [] });
        }
      });
    }
  }
  return { GLTFLoader: ScriptedGLTFLoader };
});

const {
  loadTexture,
  getTextureCacheKeys,
  invalidateTextureCacheMatching,
  clearTextureCache,
} = await import('../runtime/materialFactory.js');
const {
  loadGltfScene,
  getMeshCacheSize,
  getMeshCacheKeys,
  relocateMeshCache,
  peekLoadedMeshScene,
  clearMeshCache,
} = await import('../runtime/meshLoader.js');
const { invalidateMovedAssetCaches } = await import('../editor/assets/invalidateMovedAssetCaches.js');
const {
  loadEnvironmentEquirect,
  getEnvironmentMapCacheSize,
  clearEnvironmentMapCache,
} = await import('../runtime/environmentMapCache.js');

describe('asset move cache leftovers', () => {
  beforeEach(async () => {
    loaders.textureCalls = [];
    loaders.gltfCalls = [];
    await clearTextureCache();
    clearMeshCache({ dispose: true });
  });

  afterEach(async () => {
    await clearTextureCache();
    clearMeshCache({ dispose: true });
  });

  it('keeps the previous texture URL cached after the file would have moved', async () => {
    const oldUrl = '/assets/Project Content/Textures/tex_move.png?v=1';
    const newUrl = '/assets/Project Content/Textures/Walls/tex_move.png?v=2';
    await loadTexture(oldUrl);
    await loadTexture(newUrl);
    const keys = getTextureCacheKeys();
    expect(keys.some((k) => k.includes('/Textures/tex_move.png'))).toBe(true);
    expect(keys.some((k) => k.includes('/Textures/Walls/tex_move.png'))).toBe(true);
  });

  it('invalidates only the moved texture path and leaves unrelated entries', async () => {
    await loadTexture('/assets/Project Content/Textures/tex_move.png?v=1');
    await loadTexture('/assets/Project Content/Textures/tex_keep.png?v=1');
    const removed = await invalidateTextureCacheMatching('Project Content/Textures/tex_move.png');
    expect(removed).toBeGreaterThan(0);
    const keys = getTextureCacheKeys();
    expect(keys.some((k) => k.includes('tex_move.png'))).toBe(false);
    expect(keys.some((k) => k.includes('tex_keep.png'))).toBe(true);
  });

  it('keeps the previous mesh URL cached after the file would have moved', async () => {
    await loadGltfScene('/assets/Project Content/Meshes/mesh_move.glb');
    await loadGltfScene('/assets/Project Content/Meshes/Walls/mesh_move.glb');
    expect(getMeshCacheSize()).toBe(2);
  });

  it('re-keys a moved mesh without reloading or disposing the geometry in use', async () => {
    const oldPath = 'Project Content/Meshes/mesh_move.glb';
    const newPath = 'Project Content/Meshes/Walls/mesh_move.glb';
    await loadGltfScene(`/assets/${oldPath}`);
    await loadGltfScene('/assets/Project Content/Meshes/mesh_keep.glb');
    const scene = peekLoadedMeshScene(`/assets/${oldPath}`);
    const disposed = vi.fn();
    scene.children[0].geometry.addEventListener('dispose', disposed);

    expect(await relocateMeshCache(oldPath, newPath)).toBe(1);
    expect(await relocateMeshCache(newPath, oldPath)).toBe(1);
    expect(await relocateMeshCache(oldPath, newPath)).toBe(1);
    await loadGltfScene(`/assets/${newPath}`);

    expect(peekLoadedMeshScene(`/assets/${newPath}`)).toBe(scene);
    expect(peekLoadedMeshScene(`/assets/${oldPath}`)).toBeNull();
    expect(getMeshCacheSize()).toBe(2);
    expect(loaders.gltfCalls).toHaveLength(2);
    expect(disposed).not.toHaveBeenCalled();
  });

  it('moves a mesh that is still loading once the load finishes', async () => {
    const pending = loadGltfScene('/assets/Project Content/Meshes/mesh_move.glb');
    const moved = relocateMeshCache('Project Content/Meshes/mesh_move.glb', 'Project Content/mesh_move.glb');
    await pending;
    expect(await moved).toBe(1);
    expect(getMeshCacheKeys()).toEqual(['/assets/Project Content/mesh_move.glb']);
  });

  it('keeps one sky panorama, under the new path, after its texture moves', async () => {
    await clearEnvironmentMapCache();
    const before = { id: 'sky', kind: 'texture', path: 'Project Content/Textures/sky.png' };
    const after = { ...before, path: 'Project Content/Textures/Sky/sky.png' };
    const sky = await loadEnvironmentEquirect(`/assets/${before.path}`);
    await invalidateMovedAssetCaches([before], [after]);
    expect(await loadEnvironmentEquirect(`/assets/${after.path}`)).toBe(sky);
    expect(getEnvironmentMapCacheSize()).toBe(1);
    expect(sky.disposed).toBeUndefined();
    await clearEnvironmentMapCache();
  });

  it('drops moved textures and re-keys moved meshes after a path remap', async () => {
    await loadTexture('/assets/Project Content/Textures/tex_move.png?v=1');
    await loadTexture('/assets/Project Content/Textures/tex_keep.png?v=1');
    await loadGltfScene('/assets/Project Content/Meshes/mesh_move.glb');
    await loadGltfScene('/assets/Project Content/Meshes/mesh_keep.glb');
    await invalidateMovedAssetCaches(
      [
        { id: 'tex_move', kind: 'texture', path: 'Project Content/Textures/tex_move.png' },
        { id: 'tex_keep', kind: 'texture', path: 'Project Content/Textures/tex_keep.png' },
        { id: 'mesh_move', kind: 'mesh', path: 'Project Content/Meshes/mesh_move.glb' },
        { id: 'mesh_keep', kind: 'mesh', path: 'Project Content/Meshes/mesh_keep.glb' },
      ],
      [
        { id: 'tex_move', kind: 'texture', path: 'Project Content/Textures/Walls/tex_move.png' },
        { id: 'tex_keep', kind: 'texture', path: 'Project Content/Textures/tex_keep.png' },
        { id: 'mesh_move', kind: 'mesh', path: 'Project Content/Meshes/Walls/mesh_move.glb' },
        { id: 'mesh_keep', kind: 'mesh', path: 'Project Content/Meshes/mesh_keep.glb' },
      ],
    );
    expect(getTextureCacheKeys().some((k) => k.includes('tex_move.png'))).toBe(false);
    expect(getTextureCacheKeys().some((k) => k.includes('tex_keep.png'))).toBe(true);
    expect(getMeshCacheKeys().sort()).toEqual([
      '/assets/Project Content/Meshes/Walls/mesh_move.glb',
      '/assets/Project Content/Meshes/mesh_keep.glb',
    ]);
  });
});
