/**
 * Project switch isolation: after the previous level is released, shared texture and
 * mesh caches are disposed so the next project cannot reuse the previous GPU objects.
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

const { loadTexture, getTextureCacheSize, clearTextureCache } = await import('../runtime/materialFactory.js');
const { loadGltfScene, getMeshCacheSize, clearMeshCache } = await import('../runtime/meshLoader.js');
const { isolateProjectAssetCaches } = await import('../editor/assets/isolateProjectAssetCaches.js');

describe('project switch asset cache isolation', () => {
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

  it('clears shared texture and mesh caches so the next project reloads them', async () => {
    await loadTexture('/assets/Engine Content/Textures/tex_wall.png?v=1');
    await loadGltfScene('/assets/Engine Content/Meshes/mesh_a.glb');
    expect(getTextureCacheSize()).toBe(1);
    expect(getMeshCacheSize()).toBe(1);

    const released = await isolateProjectAssetCaches();
    expect(released.after.textures).toBe(0);
    expect(released.after.meshes).toBe(0);
    expect(getTextureCacheSize()).toBe(0);
    expect(getMeshCacheSize()).toBe(0);

    await loadTexture('/assets/Engine Content/Textures/tex_wall.png?v=1');
    expect(loaders.textureCalls).toEqual([
      '/assets/Engine Content/Textures/tex_wall.png?v=1',
      '/assets/Engine Content/Textures/tex_wall.png?v=1',
    ]);
  });

  it('clears the asset selection and waits for preview unmount before the level is replaced', async () => {
    const { releaseProjectPreviewBorrowers } = await import('../editor/assets/isolateProjectAssetCaches.js');
    const order = [];
    const clearSelection = () => { order.push('clear'); };
    const pending = releaseProjectPreviewBorrowers(clearSelection).then(() => { order.push('released'); });
    order.push('during-wait');
    await pending;
    order.push('bootstrap');
    expect(order).toEqual(['clear', 'during-wait', 'released', 'bootstrap']);
  });
});
