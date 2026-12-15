/**
 * Geometry Face/Edge/Vertex click prep: World Solid must not open Convert.
 */
import { describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Actor } from '../core/Actor.js';
import { BrushComponent } from '../components/BrushComponent.js';
import { handleGeometryPointerDown } from '../editor/viewport/viewportGeometryPointerDown.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

describe('handleGeometryPointerDown — subtractive World Solid', () => {
  it('source selects under cursor instead of converting World Solid / subtract', () => {
    const src = readFileSync(
      join(root, 'editor/viewport/viewportGeometryPointerDown.js'),
      'utf8',
    );
    expect(src).toContain('isWorldSolidActor');
    expect(src).toContain('isSubtractBrush');
    expect(src).toContain("return 'select'");
    expect(src).toContain('selectUnderCursor');
  });

  it('clicking a World Solid face selects via pickActorId and never calls convert', () => {
    const convertActorToConvexBrush = vi.fn();
    const selectActor = vi.fn();
    const setStatus = vi.fn();
    const setGeometrySelection = vi.fn();
    const solid = new Actor({ id: 'world-solid', name: 'World Solid' });
    solid.tags = ['world-solid'];
    solid.addComponent(new BrushComponent({
      size: { x: 2000, y: 400, z: 2000 },
      operation: 'add',
    }));
    const sceneView = {
      pickGizmo: () => null,
      pickGeometryFace: () => null,
      pickSurface: () => ({
        actorId: 'world-solid',
        surfaceId: 'pz#0',
        componentType: 'Brush',
      }),
      pickActorId: vi.fn(() => 'room-1'),
      _actorMeshes: new Map([['world-solid', { actor: solid }]]),
    };
    const e = {
      altKey: false,
      shiftKey: false,
      ctrlKey: false,
      metaKey: false,
      currentTarget: { setPointerCapture: vi.fn() },
    };
    handleGeometryPointerDown(e, {
      dragRef: { current: null },
      orbitRef: { current: null },
      geometryMode: 'face',
      geometrySelection: null,
      activePaneCameraMode: () => 'perspective',
      beginFaceMoveDrag: vi.fn(),
      convertActorToConvexBrush,
      selectActor,
      setGeometrySelection,
      setStatus,
    }, {
      nx: 0,
      ny: 0,
      cam: {},
      localX: 0,
      localY: 0,
      sceneView,
    });

    expect(convertActorToConvexBrush).not.toHaveBeenCalled();
    expect(sceneView.pickActorId).toHaveBeenCalled();
    expect(selectActor).toHaveBeenCalledWith('room-1', { additive: false });
    expect(setGeometrySelection).not.toHaveBeenCalled();
  });
});
