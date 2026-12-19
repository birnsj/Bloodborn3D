import { describe, expect, it, vi } from 'vitest';
import {
  beginSkySceneGizmoDrag,
  endSkySceneGizmoDrag,
  pickSkySceneActor,
  refreshSkyScenePreviewActors,
  syncSkyScenePreviewGizmo,
} from '../editor/skybox/skyScenePreviewEdit.js';

describe('skyScenePreviewEdit', () => {
  it('syncs Select-tool gizmo options onto the Preview SceneView', () => {
    const order = [];
    const view = {
      setTransformMode: vi.fn(() => { order.push('transform'); }),
      setGizmoSpace: vi.fn(() => { order.push('space'); }),
      setPivotEditMode: vi.fn(() => { order.push('pivot'); }),
      setScaleHandleStyle: vi.fn(() => { order.push('scaleStyle'); }),
    };
    syncSkyScenePreviewGizmo(view, {
      transformMode: 'rotate',
      gizmoSpace: 'local',
      pivotEditMode: false,
      scaleHandleStyle: 'gizmo',
    });
    expect(view.setTransformMode).toHaveBeenCalledWith('rotate');
    expect(view.setGizmoSpace).toHaveBeenCalledWith('local');
    expect(view.setPivotEditMode).toHaveBeenCalledWith(false);
    expect(view.setScaleHandleStyle).toHaveBeenCalledWith('gizmo');
    // Transform last — setPivotEditMode forces move on SceneView.
    expect(order.at(-1)).toBe('transform');
  });

  it('refreshes Preview actor groups from the world', () => {
    const actor = { id: 'a1' };
    const view = {
      updateActorTransform: vi.fn(),
      setSelection: vi.fn(),
    };
    const world = { getActor: vi.fn((id) => (id === 'a1' ? actor : null)) };
    refreshSkyScenePreviewActors(view, world, ['a1', 'missing']);
    expect(view.updateActorTransform).toHaveBeenCalledWith(actor);
    expect(view.setSelection).toHaveBeenCalledWith(['a1', 'missing'], world);
  });

  it('picks an actor under the cursor (additive with Shift)', () => {
    const selectActor = vi.fn();
    const sceneView = { pickActorId: vi.fn(() => 'actor_1') };
    const e = { altKey: false, shiftKey: true, ctrlKey: false, metaKey: false };
    expect(pickSkySceneActor(e, {
      sceneView,
      camera: {},
      nx: 0,
      ny: 0,
      selectActor,
    })).toBe(true);
    expect(selectActor).toHaveBeenCalledWith('actor_1', { additive: true });
  });

  it('clears selection on empty click without modifiers', () => {
    const selectActor = vi.fn();
    const sceneView = { pickActorId: vi.fn(() => null) };
    expect(pickSkySceneActor({ shiftKey: false }, {
      sceneView,
      camera: {},
      nx: 0,
      ny: 0,
      selectActor,
    })).toBe(false);
    expect(selectActor).toHaveBeenCalledWith(null);
  });

  it('starts a move gizmo drag and commits on end', () => {
    const actor = {
      transform: {
        position: { x: 0, y: 50, z: 0 },
        rotation: { x: 0, y: 0, z: 0 },
        scale: { x: 1, y: 1, z: 1 },
        toJSON() {
          return {
            position: { ...this.position },
            rotation: { ...this.rotation },
            scale: { ...this.scale },
          };
        },
      },
      getComponent: () => null,
    };
    const group = { getWorldPosition: (p) => { p.set(0, 0.5, 0); } };
    const gizmo = {
      beginDrag: vi.fn(),
      endDrag: vi.fn(),
    };
    const sceneView = {
      gizmo,
      pickGizmo: vi.fn(() => ({ kind: 'move', axis: 'x' })),
      getRaycaster: vi.fn(() => ({ ray: {} })),
      _actorMeshes: new Map([['a1', { group }]]),
    };
    const dragRef = { current: null };
    const commitTransforms = vi.fn();
    const e = {
      altKey: false,
      pointerId: 1,
      currentTarget: { setPointerCapture: vi.fn(), releasePointerCapture: vi.fn() },
    };
    const started = beginSkySceneGizmoDrag(e, {
      world: { getActor: () => actor },
      sceneView,
      camera: {},
      nx: 0,
      ny: 0,
      selectedActorIds: ['a1'],
      cameraMode: 'perspective',
      dragRef,
      orbitControls: { enabled: true },
    });
    expect(started).toBe(true);
    expect(dragRef.current.type).toBe('move');
    expect(gizmo.beginDrag).toHaveBeenCalled();
    endSkySceneGizmoDrag({
      world: { getActor: () => actor },
      sceneView,
      drag: dragRef.current,
      commitTransforms,
      orbitControls: { enabled: false },
      mode: 'edit',
    });
    expect(gizmo.endDrag).toHaveBeenCalled();
    expect(commitTransforms).toHaveBeenCalledWith(
      [expect.objectContaining({ actorId: 'a1' })],
      'Move',
    );
  });
});
