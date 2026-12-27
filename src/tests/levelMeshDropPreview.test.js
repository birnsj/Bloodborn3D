/**
 * Level Editor mesh drag/drop: the preview and the placed actor are the dragged
 * mesh, not a 50 eu placement box or a loading cube.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { ASSET_DRAG_MIME } from '../assets/assetCatalog.js';
import {
  beginAssetDrag,
  clearLiveAssetDrag,
  peekLiveAssetDrag,
} from '../editor/assets/browser/assetDrag.js';
import { createCanvasDropHandlers } from '../editor/viewport/canvasDropHandlers.js';
import {
  cloneLoadedMeshSync,
  clearMeshCache,
  seedLoadedMeshScene,
} from '../runtime/meshLoader.js';
import { SceneView } from '../runtime/SceneView.js';

const MESH_URL = '/assets/meshes/crate.glb';

function crateRoot() {
  const root = new THREE.Group();
  root.add(new THREE.Mesh(
    new THREE.SphereGeometry(0.3, 8, 6),
    new THREE.MeshBasicMaterial({ color: 0xc4a46a }),
  ));
  return root;
}

function fakeTransfer(map, types = Object.keys(map)) {
  return {
    types,
    dropEffect: 'none',
    getData: (type) => map[type] || '',
  };
}

afterEach(() => {
  clearLiveAssetDrag();
  clearMeshCache({ dispose: false });
});

describe('Level mesh drop preview', () => {
  it('remembers the live Asset Viewer drag while browsers hide getData', () => {
    const data = {};
    beginAssetDrag(
      { dataTransfer: { setData: (k, v) => { data[k] = v; }, effectAllowed: '' } },
      { id: 'mesh_crate', name: 'Crate', kind: 'mesh', type: 'mesh', folder: 'Meshes' },
    );
    expect(peekLiveAssetDrag()).toMatchObject({
      id: 'mesh_crate',
      kind: 'mesh',
      name: 'Crate',
    });
    expect(JSON.parse(data[ASSET_DRAG_MIME]).id).toBe('mesh_crate');
  });

  it('puts the dragged mesh id on the Level placement payload during dragover', () => {
    beginAssetDrag(
      { dataTransfer: { setData: () => {}, effectAllowed: '' } },
      { id: 'mesh_crate', name: 'Crate', kind: 'mesh', type: 'mesh' },
    );
    const updatePlacementPreview = vi.fn();
    const handlers = createCanvasDropHandlers({
      mode: 'edit',
      tool: 'select',
      dragMime: ASSET_DRAG_MIME,
      registry: { assets: [{ id: 'mesh_crate', kind: 'mesh', name: 'Crate' }] },
      world: {},
      gridSize: 50,
      gridSnap: true,
      runtimeRef: { current: { sceneView: {} } },
      placeSessionRef: { current: null },
      selectedActorIds: [],
      pointerNorm: () => ({ nx: 0.5, ny: 0.5, camera: {} }),
      clearPlacementSession: vi.fn(),
      resolveSurfacePose: () => ({
        valid: true,
        position: { x: 0, y: 0, z: 0 },
        rotation: { x: 0, y: 0, z: 0 },
      }),
      updatePlacementPreview,
      setTool: vi.fn(),
      setStatus: vi.fn(),
      selectActor: vi.fn(),
      setSelectedSurface: vi.fn(),
      assignSelectedSurfaceMaterial: vi.fn(),
      applySelectedMaterialToBrush: vi.fn(),
      getLensflareDefinition: vi.fn(),
      updateSelectedLight: vi.fn(),
      createBrushAtBounds: vi.fn(),
      placeLight: vi.fn(),
      placeEnvironment: vi.fn(),
      placeParticleEmitter: vi.fn(),
      placeNpcCharacter: vi.fn(),
      placePrimitiveMesh: vi.fn(),
      placePlayerSpawn: vi.fn(),
      createCell: vi.fn(),
      placeMeshAsset: vi.fn(),
      placePrefabAsset: vi.fn(),
      prompt: vi.fn(),
    });
    handlers.onCanvasDragOver({
      dataTransfer: fakeTransfer({ [ASSET_DRAG_MIME]: '' }, [ASSET_DRAG_MIME, 'text/plain']),
      clientX: 40,
      clientY: 50,
      preventDefault: vi.fn(),
    });
    expect(updatePlacementPreview).toHaveBeenCalled();
    expect(updatePlacementPreview.mock.calls[0][1]).toMatchObject({
      action: 'asset',
      assetId: 'mesh_crate',
      assetKind: 'mesh',
    });
  });

  it('clones a cached mesh immediately for the placement ghost', () => {
    seedLoadedMeshScene(MESH_URL, crateRoot());
    const cloned = cloneLoadedMeshSync(MESH_URL);
    expect(cloned?.root).toBeTruthy();
    let sphere = false;
    cloned.root.traverse((obj) => {
      if (obj.isMesh && obj.geometry?.type === 'SphereGeometry') sphere = true;
    });
    expect(sphere).toBe(true);
    expect(cloneLoadedMeshSync('/missing.glb')).toBeNull();
  });

  it('shows the dragged mesh instead of a 50 eu box', () => {
    seedLoadedMeshScene(MESH_URL, crateRoot());
    const view = Object.create(SceneView.prototype);
    view.scene = new THREE.Scene();
    view.assetResolver = { getMeshUrl: () => MESH_URL };
    view.setPlacementPreview({
      position: { x: 0, y: 0, z: 0 },
      size: { x: 50, y: 50, z: 50 },
      valid: true,
      meshAssetId: 'mesh_crate',
    });
    let sphere = false;
    let box = false;
    view._placementPreview.traverse((obj) => {
      if (!obj.isMesh || !obj.geometry) return;
      if (obj.geometry.type === 'SphereGeometry') sphere = true;
      if (obj.geometry.type === 'BoxGeometry') box = true;
    });
    expect(sphere).toBe(true);
    expect(box).toBe(false);
    view.setPlacementPreview(null);
    expect(view._placementPreview).toBeNull();
  });

  it('places a cached static mesh without a visible loading box', async () => {
    seedLoadedMeshScene(MESH_URL, crateRoot());
    const view = Object.create(SceneView.prototype);
    view._syncToken = 1;
    view._actorMeshes = new Map();
    view.selectedActorIds = [];
    view.assetResolver = { getMeshUrl: () => MESH_URL };
    view.setSelection = vi.fn();
    const group = new THREE.Group();
    view._actorMeshes.set('mesh-1', { group, visualEpoch: 1 });
    await view._addStaticMeshVisual(
      group,
      { id: 'mesh-1' },
      { assetId: 'mesh_crate' },
      1,
    );
    let sphere = false;
    let visibleBox = false;
    group.traverse((obj) => {
      if (!obj.isMesh) return;
      if (obj.geometry?.type === 'SphereGeometry') sphere = true;
      if (obj.geometry?.type === 'BoxGeometry' && obj.material?.visible !== false) {
        visibleBox = true;
      }
    });
    expect(sphere).toBe(true);
    expect(visibleBox).toBe(false);
  });
});
