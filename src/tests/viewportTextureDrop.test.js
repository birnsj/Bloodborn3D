/**
 * Dropping a texture or other non-placeable image onto the Level viewport must
 * not create a StaticMesh. Mesh and prefab drops still place.
 */
import { describe, expect, it, vi } from 'vitest';
import {
  ASSET_DRAG_MIME,
  ASSET_DRAG_MIME_TEXTURE,
} from '../assets/assetCatalog.js';
import { PROJECT_ART_ITEMS_DRAG_MIME } from '../editor/projectArt/projectArtDrag.js';
import { createCanvasDropHandlers } from '../editor/viewport/canvasDropHandlers.js';

function fakeTransfer(map) {
  return {
    types: Object.keys(map),
    dropEffect: 'none',
    effectAllowed: 'copy',
    getData: (type) => map[type] || '',
  };
}

function fakeEvent(dataTransfer) {
  return {
    dataTransfer,
    clientX: 40,
    clientY: 50,
    preventDefault: vi.fn(),
  };
}

function makeHandlers(overrides = {}) {
  const placeMeshAsset = vi.fn(() => ({ id: 'actor_mesh' }));
  const placePrefabAsset = vi.fn(async () => ({ id: 'actor_prefab' }));
  const updatePlacementPreview = vi.fn();
  const clearPlacementSession = vi.fn();
  const placeSessionRef = { current: null };
  const ctx = {
    mode: 'edit',
    tool: 'select',
    dragMime: ASSET_DRAG_MIME,
    registry: {
      assets: [
        { id: 'tex_ashlar', kind: 'texture', name: 'OpenArt PoC Ashlar' },
        { id: 'mesh_crate', kind: 'mesh', name: 'Crate' },
        { id: 'prefab_lamp', kind: 'prefab', name: 'Lamp' },
        { id: 'aud_step', kind: 'audio', name: 'Footstep' },
      ],
    },
    world: {},
    gridSize: 50,
    gridSnap: true,
    runtimeRef: { current: { sceneView: {} } },
    placeSessionRef,
    selectedActorIds: [],
    pointerNorm: () => ({ nx: 0.5, ny: 0.5, camera: {} }),
    clearPlacementSession,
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
    placeMeshAsset,
    placePrefabAsset,
    prompt: vi.fn(),
    ...overrides,
  };
  return {
    ...createCanvasDropHandlers(ctx),
    placeMeshAsset,
    placePrefabAsset,
    updatePlacementPreview,
    clearPlacementSession,
    placeSessionRef,
  };
}

function textureTransfer() {
  return fakeTransfer({
    [ASSET_DRAG_MIME]: JSON.stringify({
      id: 'tex_ashlar',
      name: 'OpenArt PoC Ashlar',
      type: 'texture',
      kind: 'texture',
    }),
    'text/plain': 'tex_ashlar',
    [ASSET_DRAG_MIME_TEXTURE]: 'tex_ashlar',
  });
}

describe('viewport texture drop', () => {
  it('does not show a placement ghost while dragging a texture', () => {
    const handlers = makeHandlers();
    const event = fakeEvent(textureTransfer());
    handlers.onCanvasDragOver(event);
    expect(event.preventDefault).not.toHaveBeenCalled();
    expect(handlers.updatePlacementPreview).not.toHaveBeenCalled();
    expect(handlers.clearPlacementSession).toHaveBeenCalled();
  });

  it('does not place a StaticMesh when a texture is dropped on the viewport', async () => {
    const handlers = makeHandlers();
    await handlers.onCanvasDrop(fakeEvent(textureTransfer()));
    expect(handlers.placeMeshAsset).not.toHaveBeenCalled();
    expect(handlers.placePrefabAsset).not.toHaveBeenCalled();
  });

  it('does not place a Project Art image as a mesh', async () => {
    const handlers = makeHandlers();
    const transfer = fakeTransfer({
      [PROJECT_ART_ITEMS_DRAG_MIME]: JSON.stringify({ itemIds: ['art_crate'] }),
      'text/plain': 'art_crate',
    });
    handlers.onCanvasDragOver(fakeEvent(transfer));
    await handlers.onCanvasDrop(fakeEvent(transfer));
    expect(handlers.updatePlacementPreview).not.toHaveBeenCalled();
    expect(handlers.placeMeshAsset).not.toHaveBeenCalled();
  });

  it('does not place audio or other non-placeable Content Browser kinds', async () => {
    const handlers = makeHandlers();
    await handlers.onCanvasDrop(fakeEvent(fakeTransfer({
      [ASSET_DRAG_MIME]: JSON.stringify({
        id: 'aud_step',
        name: 'Footstep',
        type: 'audio',
        kind: 'audio',
      }),
      'text/plain': 'aud_step',
    })));
    expect(handlers.placeMeshAsset).not.toHaveBeenCalled();
  });

  it('still places a mesh asset', async () => {
    const handlers = makeHandlers();
    await handlers.onCanvasDrop(fakeEvent(fakeTransfer({
      [ASSET_DRAG_MIME]: JSON.stringify({
        id: 'mesh_crate',
        name: 'Crate',
        type: 'mesh',
        kind: 'mesh',
      }),
      'text/plain': 'mesh_crate',
    })));
    expect(handlers.placeMeshAsset).toHaveBeenCalledTimes(1);
    expect(handlers.placeMeshAsset.mock.calls[0][0]).toMatchObject({
      id: 'mesh_crate',
      kind: 'mesh',
    });
  });

  it('still places a prefab asset', async () => {
    const handlers = makeHandlers();
    await handlers.onCanvasDrop(fakeEvent(fakeTransfer({
      [ASSET_DRAG_MIME]: JSON.stringify({
        id: 'prefab_lamp',
        name: 'Lamp',
        type: 'prefab',
        kind: 'prefab',
      }),
      'text/plain': 'prefab_lamp',
    })));
    expect(handlers.placePrefabAsset).toHaveBeenCalledTimes(1);
    expect(handlers.placeMeshAsset).not.toHaveBeenCalled();
  });
});
