import { describe, expect, it, vi } from 'vitest';
import { Actor } from '../core/Actor.js';
import { Transform } from '../core/Transform.js';
import { World } from '../core/World.js';
import { BrushComponent } from '../components/BrushComponent.js';
import { handleSnapPointerDown } from '../editor/viewport/viewportSnapPointerDown.js';
import { handleViewportKeyDown } from '../editor/viewport/viewportKeyboard.js';

function makeBrush(id, position) {
  return new Actor({
    id,
    name: id,
    transform: new Transform({ position }),
    components: [new BrushComponent({ id: `comp_${id}`, size: { x: 100, y: 100, z: 100 } })],
  });
}

function makeWorld() {
  const world = new World();
  world.addActor(makeBrush('src', { x: 0, y: 50, z: 0 }));
  world.addActor(makeBrush('dst', { x: 300, y: 50, z: 0 }));
  return world;
}

describe('snappingHelperPointer', () => {
  it('source then target calls commitTransforms', () => {
    const world = makeWorld();
    const commitTransforms = vi.fn();
    const setSnapSource = vi.fn();
    const sceneView = {
      pickSnapVertex: vi.fn()
        .mockReturnValueOnce({
          actorId: 'src',
          world: { x: 50, y: 100, z: 50 },
          local: { x: 50, y: 50, z: 50 },
        })
        .mockReturnValueOnce({
          actorId: 'dst',
          world: { x: 250, y: 100, z: 50 },
          local: { x: -50, y: 50, z: 50 },
        }),
      setSnapHelperPivot: vi.fn(),
      refreshSnapSourceWorld: (s) => s,
    };
    const ctx = {
      tool: 'snap',
      world,
      selectedActorIds: ['src'],
      snapSource: null,
      setSnapSource,
      snapTwoD: false,
      isEditorActorLocked: () => false,
      commitTransforms,
      setStatus: vi.fn(),
      activePaneCameraMode: () => 'perspective',
    };
    const pick = { nx: 0, ny: 0, cam: {}, sceneView };
    const event = { shiftKey: false, altKey: false };
    expect(handleSnapPointerDown(event, ctx, pick)).toBe(true);
    expect(setSnapSource).toHaveBeenCalled();
    ctx.snapSource = {
      actorId: 'src',
      world: { x: 50, y: 100, z: 50 },
      local: { x: 50, y: 50, z: 50 },
    };
    expect(handleSnapPointerDown(event, ctx, pick)).toBe(true);
    expect(commitTransforms).toHaveBeenCalled();
    const changes = commitTransforms.mock.calls[0][0];
    expect(changes[0].actorId).toBe('src');
    expect(commitTransforms.mock.calls[0][1]).toBe('Snap');
  });

  it('Shift duplicates first', () => {
    const world = makeWorld();
    const duplicateSelected = vi.fn(() => {
      const copy = makeBrush('src_copy', { x: 0, y: 50, z: 0 });
      world.addActor(copy);
      return ['src_copy'];
    });
    const executeCommand = vi.fn();
    const sceneView = {
      pickSnapVertex: () => ({
        actorId: 'dst',
        world: { x: 250, y: 100, z: 50 },
        local: { x: -50, y: 50, z: 50 },
      }),
    };
    const ctx = {
      tool: 'snap',
      world,
      selectedActorIds: ['src'],
      snapSource: {
        actorId: 'src',
        world: { x: 50, y: 100, z: 50 },
        local: { x: 50, y: 50, z: 50 },
      },
      setSnapSource: vi.fn(),
      snapTwoD: false,
      isEditorActorLocked: () => false,
      commitTransforms: vi.fn(),
      duplicateSelected,
      executeCommand,
      setStatus: vi.fn(),
      activePaneCameraMode: () => 'top',
    };
    handleSnapPointerDown({ shiftKey: true }, ctx, { nx: 0, ny: 0, cam: {}, sceneView });
    expect(duplicateSelected).toHaveBeenCalledWith(expect.objectContaining({
      offset: { x: 0, y: 0, z: 0 },
      recordHistory: false,
    }));
    expect(executeCommand).toHaveBeenCalled();
  });

  it('W/E/R do not leave Snap', () => {
    for (const k of ['w', 'e', 'r']) {
      const ctx = {
        mode: 'edit',
        tool: 'snap',
        world: {},
        selectedActorIds: [],
        runtimeRef: { current: null },
        placeSessionRef: { current: null },
        dragRef: { current: null },
        clipSession: null,
        pivotEditMode: false,
        setPivotEditMode: vi.fn(),
        setStatus: vi.fn(),
        setSelectedSurface: vi.fn(),
        setAlignReferenceSurface: vi.fn(),
        setTool: vi.fn(),
        setGeometrySelection: vi.fn(),
        setSnapSource: vi.fn(),
        setTransformMode: vi.fn(),
        cycleScaleTransform: vi.fn(),
        transformMode: 'move',
        uvEdit: { nudge: vi.fn(), cancelDrag: vi.fn() },
        editorSettingsRef: { current: {} },
        orbitRef: { current: { enabled: false } },
      };
      handleViewportKeyDown({
        key: k,
        ctrlKey: false,
        metaKey: false,
        altKey: false,
        target: { tagName: 'DIV' },
        preventDefault: vi.fn(),
      }, ctx);
      expect(ctx.setTool).not.toHaveBeenCalled();
      expect(ctx.setTransformMode).toHaveBeenCalled();
    }
  });
});
