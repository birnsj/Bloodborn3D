/**
 * Geometry Face/Edge/Vertex must read as element picks, not whole-object select.
 */
import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { SceneView } from '../runtime/SceneView.js';
import { handleGeometryPointerDown } from '../editor/viewport/viewportGeometryPointerDown.js';
import { Actor } from '../core/Actor.js';
import { ConvexBrushComponent } from '../components/ConvexBrushComponent.js';

function makeSelectView() {
  const view = Object.create(SceneView.prototype);
  view.viewportColors = { selection: 0xffcc33 };
  view.selectionHighlightOpacity = 0.5;
  view.selectionBoundsVisible = false;
  view.selectedActorIds = [];
  view.selectedSurfaces = [];
  view.selectedSurface = null;
  view.geometrySelection = null;
  view._objectHighlightOverlays = [];
  view._selectionHelpers = [];
  view._showSelectionChrome = () => true;
  view._clearObjectHighlights = SceneView.prototype._clearObjectHighlights;
  view._addObjectHighlight = SceneView.prototype._addObjectHighlight;
  view._clearSelectionHelpers = () => {};
  view._updateGizmo = () => {};
  view.scene = { add() {} };
  const group = new THREE.Group();
  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshBasicMaterial(),
  );
  mesh.userData.pickable = true;
  group.add(mesh);
  view._actorMeshes = new Map([['wall', { group }]]);
  return view;
}

describe('Geometry element selection chrome', () => {
  it('skips whole-brush highlight when that actor has a geometry face pick', () => {
    const view = makeSelectView();
    view.geometrySelection = {
      mode: 'face',
      items: [{ actorId: 'wall', ids: ['pz'] }],
      primary: { actorId: 'wall', id: 'pz' },
    };
    SceneView.prototype.setSelection.call(view, ['wall']);
    expect(view._objectHighlightOverlays).toHaveLength(0);
  });

  it('still tints the whole actor when geometry selection is empty', () => {
    const view = makeSelectView();
    SceneView.prototype.setSelection.call(view, ['wall']);
    expect(view._objectHighlightOverlays.length).toBeGreaterThan(0);
  });

  it('builds a face overlay with fill and outline', () => {
    const view = Object.create(SceneView.prototype);
    const geometry = {
      vertices: [
        { id: 'a', p: [0, 0, 0] },
        { id: 'b', p: [100, 0, 0] },
        { id: 'c', p: [100, 100, 0] },
        { id: 'd', p: [0, 100, 0] },
      ],
    };
    const overlay = SceneView.prototype._buildFaceOverlayMesh.call(
      view,
      geometry,
      { id: 'pz', loop: ['a', 'b', 'c', 'd'] },
    );
    expect(overlay?.userData?.geometryFaceOverlay).toBe(true);
    expect(overlay.children.some((c) => c.isMesh)).toBe(true);
    expect(overlay.children.some((c) => c.isLineSegments)).toBe(true);
  });
});

describe('Geometry pointer additive flag', () => {
  it('plain face click replaces selection; Shift keeps additive', () => {
    const actor = new Actor({ id: 'wall', name: 'Wall' });
    actor.addComponent(new ConvexBrushComponent({
      geometry: {
        vertices: [
          { id: 'v0', p: [-50, -50, -50] },
          { id: 'v1', p: [50, -50, -50] },
          { id: 'v2', p: [50, 50, -50] },
          { id: 'v3', p: [-50, 50, -50] },
          { id: 'v4', p: [-50, -50, 50] },
          { id: 'v5', p: [50, -50, 50] },
          { id: 'v6', p: [50, 50, 50] },
          { id: 'v7', p: [-50, 50, 50] },
        ],
        faces: [
          { id: 'nz', loop: ['v0', 'v3', 'v2', 'v1'] },
          { id: 'pz', loop: ['v4', 'v5', 'v6', 'v7'] },
        ],
      },
    }));
    const setGeometrySelection = vi.fn();
    const sceneView = {
      pickGizmo: () => null,
      pickGeometryFace: () => ({ actorId: 'wall', faceId: 'pz' }),
      pickSurface: () => ({ actorId: 'wall', componentType: 'ConvexBrush', surfaceId: 'pz' }),
      _actorMeshes: new Map([['wall', { actor }]]),
    };
    const ctx = {
      dragRef: { current: null },
      orbitRef: { current: null },
      geometryMode: 'face',
      geometrySelection: { mode: 'face', items: [], primary: null },
      activePaneCameraMode: () => 'perspective',
      beginFaceMoveDrag: vi.fn(),
      convertActorToConvexBrush: vi.fn(),
      selectActor: vi.fn(),
      setGeometrySelection,
      setStatus: vi.fn(),
    };
    const pick = { nx: 0, ny: 0, cam: {}, localX: 0, localY: 0, sceneView };
    handleGeometryPointerDown({
      altKey: false, shiftKey: false, ctrlKey: false, metaKey: false,
      currentTarget: { setPointerCapture: vi.fn() },
    }, ctx, pick);
    expect(setGeometrySelection).toHaveBeenCalledWith(
      expect.objectContaining({ mode: 'face' }),
      { additive: false },
    );

    setGeometrySelection.mockClear();
    handleGeometryPointerDown({
      altKey: false, shiftKey: true, ctrlKey: false, metaKey: false,
      currentTarget: { setPointerCapture: vi.fn() },
    }, ctx, pick);
    expect(setGeometrySelection).toHaveBeenCalledWith(
      expect.anything(),
      { additive: true },
    );
  });
});
