/**
 * Viewport right-click target: the menu picks the same object as a left-click (nearest hit).
 * A brush wall behind a light must not take over the selection.
 */
import { describe, expect, it, vi } from 'vitest';
import { openViewportContextMenu } from '../editor/viewport/viewportContextMenu.js';

function setup({ hits, surfaceHit, selectedActorIds = [], pickActorId } = {}) {
  const selectActor = vi.fn();
  const openContextMenu = vi.fn();
  const actors = {
    light: { id: 'light', getComponent: () => null, prefab: null },
    wall: { id: 'wall', getComponent: () => null, prefab: null },
  };
  const sceneView = {
    camera: {},
    pickWorldHits: () => hits,
    pickSurface: () => surfaceHit,
    // Left-click may prefer lights; RMB must ignore this for face targeting.
    pickActorId: pickActorId || (() => hits.find((h) => h.lightPickProxy)?.actorId || hits[0]?.actorId || null),
  };
  const ctx = {
    mode: 'edit',
    runtimeRef: { current: { sceneView } },
    world: { getActor: (id) => actors[id] || null },
    pointerNorm: () => ({ nx: 0, ny: 0, camera: sceneView.camera }),
    selectedActorIds,
    materialDefs: {},
    selectActor,
    setSelectedSurface: vi.fn(),
    getSelectedSurfaceMaterialId: () => null,
    fitSelectedSurfaceUv: vi.fn(),
    assignSelectedSurfaceUv: vi.fn(),
    resetSelectedSurfaceUv: vi.fn(),
    setStatus: vi.fn(),
    openContextMenu,
  };
  openViewportContextMenu(10, 20, ctx);
  return { selectActor, openContextMenu };
}

describe('viewport right-click target', () => {
  it('selects the nearest object (a light) even when a brush wall is behind it', () => {
    // No authored face under the cursor — actor pick prefers the nearer light.
    const { selectActor, openContextMenu } = setup({
      hits: [{ actorId: 'light', distance: 1 }, { actorId: 'wall', distance: 5 }],
      surfaceHit: null,
    });
    expect(selectActor).toHaveBeenCalledWith('light', { additive: false });
    expect(selectActor).not.toHaveBeenCalledWith('wall', expect.anything());
    expect(openContextMenu).toHaveBeenCalled();
  });

  it('Select-tool RMB selects the object without forcing a face', () => {
    const selectActor = vi.fn();
    const setSelectedSurface = vi.fn();
    const openContextMenu = vi.fn();
    const actors = {
      wall: { id: 'wall', getComponent: () => null, prefab: null },
    };
    const sceneView = {
      camera: {},
      pickWorldHits: () => [{ actorId: 'wall', distance: 2 }],
      pickSurface: () => ({
        actorId: 'wall',
        surfaceId: 'wall_north_face',
        meshUuid: 'mesh-1',
        faceIndex: 4,
      }),
      pickActorId: () => 'wall',
    };
    openViewportContextMenu(10, 20, {
      mode: 'edit',
      tool: 'select',
      runtimeRef: { current: { sceneView } },
      world: { getActor: (id) => actors[id] || null },
      pointerNorm: () => ({ nx: 0, ny: 0, camera: sceneView.camera }),
      selectedActorIds: [],
      materialDefs: {},
      selectActor,
      setSelectedSurface,
      getSelectedSurfaceMaterialId: () => null,
      fitSelectedSurfaceUv: vi.fn(),
      assignSelectedSurfaceUv: vi.fn(),
      resetSelectedSurfaceUv: vi.fn(),
      setStatus: vi.fn(),
      openContextMenu,
    });
    expect(setSelectedSurface).not.toHaveBeenCalled();
    expect(selectActor).toHaveBeenCalledWith('wall', { additive: false });
    const items = openContextMenu.mock.calls[0][0].items;
    expect(items.find((i) => i?.id === 'face-get-material')).toBeUndefined();
    // No structural count helper → object dress items stay hidden in this stub.
    expect(items.find((i) => i?.id === 'object-get-material')).toBeUndefined();
  });

  it('Surface-tool keeps the face target when the wall is nearer than a light further along the ray', () => {
    const selectActor = vi.fn();
    const setSelectedSurface = vi.fn();
    const openContextMenu = vi.fn();
    const actors = {
      wall: { id: 'wall', getComponent: () => null, prefab: null },
    };
    const sceneView = {
      camera: {},
      pickWorldHits: () => [
        { actorId: 'wall', distance: 2 },
        { actorId: 'light', distance: 6, lightPickProxy: true },
      ],
      // Would steal left-click; must not steal face RMB.
      pickActorId: () => 'light',
      pickSurface: () => ({
        actorId: 'wall',
        surfaceId: 'wall_north_face',
        meshUuid: 'mesh-1',
        faceIndex: 4,
      }),
    };
    openViewportContextMenu(10, 20, {
      mode: 'edit',
      tool: 'surface',
      runtimeRef: { current: { sceneView } },
      world: { getActor: (id) => actors[id] || null },
      pointerNorm: () => ({ nx: 0, ny: 0, camera: sceneView.camera }),
      selectedActorIds: [],
      materialDefs: {},
      selectActor,
      setSelectedSurface,
      getSelectedSurfaceMaterialId: () => null,
      fitSelectedSurfaceUv: vi.fn(),
      assignSelectedSurfaceUv: vi.fn(),
      resetSelectedSurfaceUv: vi.fn(),
      setStatus: vi.fn(),
      openContextMenu,
    });
    expect(setSelectedSurface).toHaveBeenCalledWith({
      actorId: 'wall',
      surfaceId: 'wall_north_face',
      meshUuid: 'mesh-1',
      faceIndex: 4,
    });
    expect(selectActor).toHaveBeenCalledWith('wall', { additive: false });
    // Face tint before actor select — the reverse order used to clear the highlight.
    expect(setSelectedSurface.mock.invocationCallOrder[0])
      .toBeLessThan(selectActor.mock.invocationCallOrder[0]);
  });

  it('does not reselect an object that is already selected', () => {
    const { selectActor } = setup({
      hits: [{ actorId: 'light', distance: 1 }],
      surfaceHit: null,
      selectedActorIds: ['light'],
    });
    expect(selectActor).not.toHaveBeenCalled();
  });

  it('keeps a multi-actor selection when Select-tool RMB hits a face on an already-selected actor', () => {
    const selectActor = vi.fn();
    const setSelectedSurface = vi.fn();
    const openContextMenu = vi.fn();
    const actors = {
      wall: { id: 'wall', getComponent: () => null, prefab: null },
      box: { id: 'box', getComponent: () => null, prefab: null },
    };
    const sceneView = {
      camera: {},
      pickWorldHits: () => [{ actorId: 'wall', distance: 1 }],
      pickSurface: () => ({
        actorId: 'wall',
        surfaceId: 'pz',
        meshUuid: 'm1',
        faceIndex: 0,
      }),
      pickActorId: () => 'wall',
    };
    openViewportContextMenu(10, 20, {
      mode: 'edit',
      tool: 'select',
      runtimeRef: { current: { sceneView } },
      world: { getActor: (id) => actors[id] || null },
      pointerNorm: () => ({ nx: 0, ny: 0, camera: sceneView.camera }),
      selectedActorIds: ['wall', 'box'],
      selectedSurfaces: [],
      materialDefs: {},
      selectActor,
      setSelectedSurface,
      getSelectedSurfaceMaterialId: () => null,
      fitSelectedSurfaceUv: vi.fn(),
      assignSelectedSurfaceUv: vi.fn(),
      resetSelectedSurfaceUv: vi.fn(),
      countSelectedStructuralActors: () => 2,
      getSelectedActorMaterialId: () => 'mat_wall',
      getSelectedActorUv: () => ({ scale: { x: 1, y: 1 }, offset: { x: 0, y: 0 }, rotation: 0 }),
      applySelectedMaterialToBrush: vi.fn(),
      applySelectedActorUv: vi.fn(),
      setStatus: vi.fn(),
      openContextMenu,
    });
    expect(setSelectedSurface).not.toHaveBeenCalled();
    expect(selectActor).not.toHaveBeenCalled();
    const items = openContextMenu.mock.calls[0][0].items;
    expect(items.find((i) => i?.id === 'duplicate')?.label).toBe('Duplicate 2 Actors');
    expect(items.find((i) => i?.id === 'face-get-material')).toBeUndefined();
    expect(items.find((i) => i?.id === 'object-get-material')).toBeTruthy();
    expect(items.find((i) => i?.id === 'object-assign-material')?.label).toBe('Assign Material (2 objects)');
    expect(items.find((i) => i?.id === 'object-texture')).toBeTruthy();
  });

  it('Surface-tool RMB on a selected actor still forces the hit face', () => {
    const selectActor = vi.fn();
    const setSelectedSurface = vi.fn();
    const openContextMenu = vi.fn();
    const actors = {
      wall: { id: 'wall', getComponent: () => null, prefab: null },
      box: { id: 'box', getComponent: () => null, prefab: null },
    };
    const sceneView = {
      camera: {},
      pickWorldHits: () => [{ actorId: 'wall', distance: 1 }],
      pickSurface: () => ({
        actorId: 'wall',
        surfaceId: 'pz',
        meshUuid: 'm1',
        faceIndex: 0,
      }),
      pickActorId: () => 'wall',
    };
    openViewportContextMenu(10, 20, {
      mode: 'edit',
      tool: 'surface',
      runtimeRef: { current: { sceneView } },
      world: { getActor: (id) => actors[id] || null },
      pointerNorm: () => ({ nx: 0, ny: 0, camera: sceneView.camera }),
      selectedActorIds: ['wall', 'box'],
      selectedSurfaces: [],
      materialDefs: {},
      selectActor,
      setSelectedSurface,
      getSelectedSurfaceMaterialId: () => null,
      fitSelectedSurfaceUv: vi.fn(),
      assignSelectedSurfaceUv: vi.fn(),
      resetSelectedSurfaceUv: vi.fn(),
      setStatus: vi.fn(),
      openContextMenu,
    });
    expect(setSelectedSurface).toHaveBeenCalledWith({
      actorId: 'wall',
      surfaceId: 'pz',
      meshUuid: 'm1',
      faceIndex: 0,
    });
    expect(selectActor).toHaveBeenCalledWith('wall', { additive: false });
    const items = openContextMenu.mock.calls[0][0].items;
    expect(items.find((i) => i.id === 'duplicate')?.label).toBe('Duplicate');
    expect(items.find((i) => i.id === 'face-get-material')).toBeTruthy();
  });

  it('keeps a multi-surface selection when right-clicking a face already in the set', () => {
    const selectActor = vi.fn();
    const setSelectedSurface = vi.fn();
    const openContextMenu = vi.fn();
    const assignSelectedSurfaceMaterial = vi.fn();
    const actors = {
      wall: { id: 'wall', getComponent: () => null, prefab: null },
    };
    const surfaces = [
      { actorId: 'wall', surfaceId: 'pz', meshUuid: 'm1' },
      { actorId: 'wall', surfaceId: 'px', meshUuid: 'm1' },
    ];
    const sceneView = {
      camera: {},
      pickWorldHits: () => [{ actorId: 'wall', distance: 1 }],
      pickSurface: () => ({
        actorId: 'wall',
        surfaceId: 'pz',
        meshUuid: 'm1',
        faceIndex: 0,
      }),
      pickActorId: () => 'wall',
    };
    openViewportContextMenu(10, 20, {
      mode: 'edit',
      tool: 'surface',
      runtimeRef: { current: { sceneView } },
      world: { getActor: (id) => actors[id] || null },
      pointerNorm: () => ({ nx: 0, ny: 0, camera: sceneView.camera }),
      selectedActorIds: ['wall'],
      selectedSurfaces: surfaces,
      materialDefs: {},
      selectActor,
      setSelectedSurface,
      getSelectedSurfaceMaterialId: () => 'mat_a',
      assignSelectedSurfaceMaterial,
      fitSelectedSurfaceUv: vi.fn(),
      assignSelectedSurfaceUv: vi.fn(),
      resetSelectedSurfaceUv: vi.fn(),
      setStatus: vi.fn(),
      openContextMenu,
    });
    expect(setSelectedSurface).not.toHaveBeenCalled();
    expect(selectActor).not.toHaveBeenCalled();
    const items = openContextMenu.mock.calls[0][0].items;
    const assign = items.find((i) => i.id === 'face-assign-material');
    expect(assign.label).toBe('Assign Material (2 faces)');
  });
});
