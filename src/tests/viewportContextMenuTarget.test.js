/**
 * Viewport right-click target: the menu picks the same object as a left-click (nearest hit).
 * A brush wall behind a light must not take over the selection.
 */
import { describe, expect, it, vi } from 'vitest';
import { openViewportContextMenu } from '../editor/viewport/viewportContextMenu.js';

function setup({ hits, surfaceHit, selectedActorIds = [] }) {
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
    const { selectActor, openContextMenu } = setup({
      hits: [{ actorId: 'light', distance: 1 }, { actorId: 'wall', distance: 5 }],
      surfaceHit: { actorId: 'wall', surfaceId: 'wall_north_face' },
    });
    expect(selectActor).toHaveBeenCalledWith('light', { additive: false });
    expect(selectActor).not.toHaveBeenCalledWith('wall', expect.anything());
    expect(openContextMenu).toHaveBeenCalled();
  });

  it('keeps the face target when the wall is the nearest object', () => {
    const { selectActor } = setup({
      hits: [{ actorId: 'wall', distance: 2 }, { actorId: 'light', distance: 6 }],
      surfaceHit: { actorId: 'wall', surfaceId: 'wall_north_face' },
    });
    expect(selectActor).toHaveBeenCalledWith('wall', { additive: false });
  });

  it('does not reselect an object that is already selected', () => {
    const { selectActor } = setup({
      hits: [{ actorId: 'light', distance: 1 }],
      surfaceHit: null,
      selectedActorIds: ['light'],
    });
    expect(selectActor).not.toHaveBeenCalled();
  });
});
