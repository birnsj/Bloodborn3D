import { describe, expect, it, vi } from 'vitest';
import { ASSET_DRAG_MIME } from '../assets/assetCatalog.js';
import {
  dataTransferHasSkyScenePlaceable,
  resolveSkySceneSurfacePose,
  skyScenePlaceableFromDataTransfer,
} from '../editor/skybox/skyScenePreviewPlacement.js';

function fakeTransfer(map = {}, types = Object.keys(map)) {
  return {
    types,
    getData: (mime) => map[mime] || '',
  };
}

describe('skyScenePreviewPlacement', () => {
  it('detects generic asset drags as placeable candidates', () => {
    expect(dataTransferHasSkyScenePlaceable(
      fakeTransfer({ [ASSET_DRAG_MIME]: '{}' }, [ASSET_DRAG_MIME]),
    )).toBe(true);
    expect(dataTransferHasSkyScenePlaceable(fakeTransfer({}, []))).toBe(false);
  });

  it('resolves mesh placeables with upright payload', () => {
    const registry = {
      assets: [{ id: 'mesh_a', kind: 'mesh', name: 'Prop', meta: {} }],
    };
    const result = skyScenePlaceableFromDataTransfer(
      fakeTransfer({
        [ASSET_DRAG_MIME]: JSON.stringify({ id: 'mesh_a', kind: 'mesh', name: 'Prop' }),
      }),
      registry,
    );
    expect(result.error).toBeUndefined();
    expect(result.payload).toEqual({
      action: 'asset',
      assetId: 'mesh_a',
      assetKind: 'mesh',
      label: 'Prop',
      placement: 'upright',
    });
  });

  it('falls back to the construction plane when the scene has no hits', () => {
    const sceneView = {
      pickWorldHits: vi.fn(() => []),
      pickConstructionPoint: vi.fn(() => ({ x: 100, y: 0, z: -50 })),
      camera: {},
    };
    const pose = resolveSkySceneSurfacePose(
      sceneView,
      0,
      0,
      sceneView.camera,
      { placement: 'upright' },
      { gridSize: 25, gridSnap: false },
    );
    expect(pose.valid).toBe(true);
    expect(pose.position).toEqual({ x: 100, y: 0, z: -50 });
    expect(sceneView.pickConstructionPoint).toHaveBeenCalled();
  });
});
