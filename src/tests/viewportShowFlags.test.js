/**
 * Per-pane Show flags hide tagged helpers independently. Game View still wins for helpers;
 * selection bounds survive G. Collision needs the pane flag and the mesh Details opt-in.
 */
import { describe, expect, it, vi } from 'vitest';
import { SceneView } from '../runtime/SceneView.js';
import { resolvePaneShowFlag } from '../runtime/viewport/viewportPrefs.js';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

function fakeView() {
  const view = Object.create(SceneView.prototype);
  view.editMode = true;
  view.gameView = false;
  view.showGrid = true;
  view.selectionBoundsVisible = true;
  view.lightHelpersVisible = true;
  view.showPlayerStart = true;
  view.showCharacters = true;
  view.showParticles = true;
  view.showEnvironmentHandles = true;
  view.showFolders = true;
  view.subtractFillVisible = true;
  view.subtractEdgesVisible = true;
  view.showCollision = true;
  view.selectedActorIds = [];
  view._uvEditMode = false;
  view.gridHelper = { visible: true };
  view.gizmo = { setVisible: vi.fn() };
  view._createPreview = { visible: true };
  view._surfaceHighlight = { visible: true };
  view._selectionHelpers = [{ visible: true }];
  view._objectHighlightOverlays = [];
  view._surfaceHighlightOverlays = [];
  view._geometryFaceOverlays = [];
  const nodes = {
    light: { userData: { editorOnly: true, bbLightGizmo: true }, visible: true, parent: null },
    spawn: { userData: { editorOnly: true, bbPlayerStart: true }, visible: true, parent: null },
    character: { userData: { editorOnly: true, bbCharacterPreview: true }, visible: true, parent: null },
    particle: { userData: { editorOnly: true, bbParticleHandle: true }, visible: true, parent: null },
    env: { userData: { editorOnly: true, bbEnvironmentHandle: true }, visible: true, parent: null },
    folder: { userData: { editorOnly: true, bbFolderHandle: true }, visible: true, parent: null },
    fill: { userData: { brushOperation: 'subtract' }, visible: true, parent: null },
    edges: { userData: { brushOperation: 'subtract-edges' }, visible: true, parent: null },
    collision: { userData: { editorOnly: true, bbCollisionHelper: true }, visible: true, parent: null },
  };
  view._actorMeshes = new Map([
    ['a', {
      group: {
        traverse(fn) {
          for (const node of Object.values(nodes)) fn(node);
        },
      },
    }],
  ]);
  return { view, nodes };
}

describe('viewport Show flags', () => {
  it('missing pane keys stay on', () => {
    expect(resolvePaneShowFlag({}, 'showLights')).toBe(true);
    expect(resolvePaneShowFlag({ paneState: { showLights: false } }, 'showLights')).toBe(false);
  });

  it('hides tagged helpers independently when overlays are on', () => {
    const { view, nodes } = fakeView();
    view._applyPaneShowFlags({
      showLights: false,
      showPlayerStart: false,
      showCharacters: false,
      showParticles: true,
      showEnvironmentHandles: false,
      showFolders: false,
      showSubtractFill: false,
      showSubtractEdges: true,
      showCollision: false,
      showSelectionBounds: false,
    });
    expect(nodes.light.visible).toBe(false);
    expect(nodes.spawn.visible).toBe(false);
    expect(nodes.character.visible).toBe(false);
    expect(nodes.particle.visible).toBe(true);
    expect(nodes.env.visible).toBe(false);
    expect(nodes.folder.visible).toBe(false);
    expect(nodes.fill.visible).toBe(false);
    expect(nodes.edges.visible).toBe(true);
    expect(nodes.collision.visible).toBe(false);
    expect(view._selectionHelpers[0].visible).toBe(false);
  });

  it('applies Show flags in the per-pane render loop and restores the active pane', () => {
    const rendering = readFileSync(join(root, 'runtime/sceneView/viewportRendering.js'), 'utf8');
    expect(rendering).toContain('this._applyPaneShowFlags(pane)');
    expect(rendering).toContain('this._applyPaneShowFlags(active)');
    const paneFlags = rendering.slice(
      rendering.indexOf('_applyPaneShowFlags(pane) {'),
      rendering.indexOf('setEditMode(editMode)'),
    );
    expect(paneFlags).not.toContain('requestLevelCollisionOverlay');
    const mesh = readFileSync(join(root, 'runtime/physics/colliderDebugDraw.js'), 'utf8');
    expect(mesh).toContain('mesh.userData.bbCollisionHelper = true');
    expect(mesh).toContain('mesh.userData.editorOnly = true');
  });
});
