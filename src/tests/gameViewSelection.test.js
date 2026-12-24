/**
 * Game View (G) hides light icons / helpers, but keeps the construction grid and
 * selection chrome so pressing G does not look like deselect.
 */
import { describe, expect, it, vi } from 'vitest';
import { SceneView } from '../runtime/SceneView.js';

describe('Game View selection chrome', () => {
  it('stays available in edit mode while Game View is on', () => {
    const view = Object.create(SceneView.prototype);
    view.editMode = true;
    view.gameView = false;
    expect(view._showEditorOverlays()).toBe(true);
    expect(view._showSelectionChrome()).toBe(true);

    view.gameView = true;
    expect(view._showEditorOverlays()).toBe(false);
    expect(view._showSelectionChrome()).toBe(true);
  });

  it('hides helpers but keeps the gizmo, bounds, and selection tint', () => {
    const view = Object.create(SceneView.prototype);
    view.editMode = true;
    view.gameView = true;
    view.showGrid = true;
    view.selectionBoundsVisible = true;
    view.selectedActorIds = ['wall'];
    view._uvEditMode = false;
    view.gridHelper = { visible: true };
    view.gizmo = { setVisible: vi.fn() };
    view._createPreview = { visible: true };
    view._surfaceHighlight = { visible: true };
    view._selectionHelpers = [{ visible: false }];
    view._objectHighlightOverlays = [{ visible: false, userData: { bbSelectionChrome: true } }];
    view._surfaceHighlightOverlays = [
      { visible: false, userData: { bbSelectionChrome: true } },
      { visible: true, userData: {} },
    ];
    view._geometryFaceOverlays = [{ visible: true }];
    view._actorMeshes = new Map([
      ['wall', {
        group: {
          traverse(fn) {
            fn({ userData: { editorOnly: true, bbSelectionChrome: true }, visible: false });
            fn({ userData: { editorOnly: true }, visible: true });
          },
        },
      }],
    ]);

    view._applyEditorOverlayVisibility();

    expect(view.gridHelper.visible).toBe(true);
    expect(view._createPreview.visible).toBe(false);
    expect(view._surfaceHighlight.visible).toBe(false);
    expect(view._geometryFaceOverlays[0].visible).toBe(false);
    expect(view.gizmo.setVisible).toHaveBeenCalledWith(true);
    expect(view._selectionHelpers[0].visible).toBe(true);
    expect(view._objectHighlightOverlays[0].visible).toBe(true);
    expect(view._surfaceHighlightOverlays[0].visible).toBe(true);
    expect(view._surfaceHighlightOverlays[1].visible).toBe(false);
  });

  it('still hides helper kinds in Game View even when the pane Show flags are on', () => {
    const view = Object.create(SceneView.prototype);
    view.editMode = true;
    view.gameView = true;
    view.showGrid = true;
    view.selectionBoundsVisible = true;
    view.lightHelpersVisible = true;
    view.showPlayerStart = true;
    view.showCollision = true;
    view.selectedActorIds = ['wall'];
    view._uvEditMode = false;
    view.gridHelper = { visible: true };
    view.gizmo = { setVisible: vi.fn() };
    view._createPreview = { visible: true };
    view._surfaceHighlight = { visible: true };
    view._selectionHelpers = [{ visible: false }];
    view._objectHighlightOverlays = [];
    view._surfaceHighlightOverlays = [];
    view._geometryFaceOverlays = [];
    const light = { userData: { editorOnly: true, bbLightGizmo: true }, visible: true };
    const spawn = { userData: { editorOnly: true, bbPlayerStart: true }, visible: true };
    const collision = { userData: { editorOnly: true, bbCollisionHelper: true }, visible: true };
    view._actorMeshes = new Map([
      ['wall', {
        group: {
          traverse(fn) {
            fn(light);
            fn(spawn);
            fn(collision);
          },
        },
      }],
    ]);

    view._applyEditorOverlayVisibility();

    expect(light.visible).toBe(false);
    expect(spawn.visible).toBe(false);
    expect(collision.visible).toBe(false);
    expect(view._selectionHelpers[0].visible).toBe(true);
  });

  it('keeps the construction grid visible in Game View when the Grid button is on', () => {
    const view = Object.create(SceneView.prototype);
    view.editMode = true;
    view.gameView = true;
    view.showGrid = true;
    view.selectionBoundsVisible = true;
    view.selectedActorIds = [];
    view._uvEditMode = false;
    view.gridHelper = { visible: false };
    view.gizmo = { setVisible: vi.fn() };
    view._createPreview = { visible: true };
    view._surfaceHighlight = { visible: true };
    view._selectionHelpers = [];
    view._objectHighlightOverlays = [];
    view._surfaceHighlightOverlays = [];
    view._geometryFaceOverlays = [];
    view._actorMeshes = new Map();

    view._applyEditorOverlayVisibility();
    expect(view.gridHelper.visible).toBe(true);
    expect(view._createPreview.visible).toBe(false);

    view.showGrid = false;
    view._applyEditorOverlayVisibility();
    expect(view.gridHelper.visible).toBe(false);
  });

  it('hides the Metrics height ruler in Game View and Play', () => {
    const view = Object.create(SceneView.prototype);
    view.editMode = true;
    view.gameView = true;
    view.showGrid = true;
    view.selectionBoundsVisible = true;
    view.selectedActorIds = [];
    view._uvEditMode = false;
    view.gridHelper = { visible: true };
    view.gizmo = { setVisible: vi.fn() };
    view._selectionHelpers = [];
    view._objectHighlightOverlays = [];
    view._surfaceHighlightOverlays = [];
    view._geometryFaceOverlays = [];
    view._actorMeshes = new Map();
    const marks = { visible: true };
    view.scene = {
      userData: {},
      getObjectByName: (name) => (name === 'bbScaleMarks' ? marks : null),
    };

    view._applyEditorOverlayVisibility();
    expect(marks.visible).toBe(false);
    expect(view.scene.userData.bbShowEditorOverlays).toBe(false);

    view.gameView = false;
    view._applyEditorOverlayVisibility();
    expect(marks.visible).toBe(true);
    expect(view.scene.userData.bbShowEditorOverlays).toBe(true);

    view.editMode = false;
    view._applyEditorOverlayVisibility();
    expect(marks.visible).toBe(false);
  });

  it('still clears selection chrome in Play', () => {
    const view = Object.create(SceneView.prototype);
    view.editMode = false;
    view.gameView = false;
    view.selectedActorIds = ['wall'];
    view._uvEditMode = false;
    view.selectionBoundsVisible = true;
    view.gridHelper = { visible: true };
    view.gizmo = { setVisible: vi.fn() };
    view._selectionHelpers = [{ visible: true }];
    view._objectHighlightOverlays = [{ visible: true }];
    view._geometryFaceOverlays = [];
    view._actorMeshes = new Map();

    view._applyEditorOverlayVisibility();

    expect(view._showSelectionChrome()).toBe(false);
    expect(view.gizmo.setVisible).toHaveBeenCalledWith(false);
    expect(view._selectionHelpers[0].visible).toBe(false);
    expect(view._objectHighlightOverlays[0].visible).toBe(false);
  });
});
