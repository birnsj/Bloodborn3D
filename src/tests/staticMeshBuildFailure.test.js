/**
 * A static mesh build that throws must leave the actor selectable, and must not
 * leave a placeholder that holds the startup bar.
 */
import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';

vi.mock('../runtime/createThreeStaticMesh.js', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    buildStaticMeshVisual: vi.fn(async () => {
      throw new Error('mesh build failed');
    }),
  };
});

vi.mock('../runtime/meshLoader.js', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    cloneLoadedMeshSync: () => null,
    cloneLoadedMesh: vi.fn(async () => null),
  };
});

const { SceneView } = await import('../runtime/SceneView.js');

describe('static mesh build failure', () => {
  it('keeps a pickable proxy and clears the boot placeholder', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const view = Object.create(SceneView.prototype);
    view._syncToken = 1;
    view._actorMeshes = new Map();
    view.selectedActorIds = [];
    view.assetResolver = { getMeshUrl: () => '/assets/cube.glb' };
    view.setSelection = vi.fn();
    view._stampActorVisual = (obj, actorId) => {
      obj.userData.actorId = actorId;
    };
    const group = new THREE.Group();
    view._actorMeshes.set('mesh-1', { group, visualEpoch: 1 });

    await view._addStaticMeshVisual(group, { id: 'mesh-1' }, { assetId: 'cube' }, 1);

    const pickable = [];
    let placeholder = false;
    group.traverse((obj) => {
      if (obj.userData?.pickable) pickable.push(obj);
      if (obj.userData?.placeholder) placeholder = true;
    });
    expect(pickable.length).toBeGreaterThan(0);
    expect(pickable[0].userData.actorId).toBe('mesh-1');
    expect(placeholder).toBe(false);
    warn.mockRestore();
  });
});
