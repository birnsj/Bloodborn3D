import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { RampComponent } from '../components/RampComponent.js';
import { applyDisplayMode, restoreDisplayMode } from '../runtime/viewport/viewportDisplay.js';

const { SceneView } = await import('../runtime/SceneView.js');

/** Minimal SceneView with only what a brush visual needs (no WebGL). */
function makeView(editMode) {
  const view = Object.create(SceneView.prototype);
  view.editMode = editMode;
  view.maxAnisotropy = 8;
  view._applySurfaceMaterials = vi.fn();
  return view;
}

function buildRampGroup(editMode) {
  const group = new THREE.Group();
  makeView(editMode)._addRampVisual(group, { id: 'ramp_1' }, new RampComponent({}), 1);
  return group;
}

const outlines = (group) => group.children.filter((c) => c.isLineSegments);

describe('brush edge outlines follow the viewport View mode', () => {
  it('are hidden in Lit and tagged as view-mode edge overlays', () => {
    const lines = outlines(buildRampGroup(true));
    expect(lines).toHaveLength(1);
    expect(lines[0].visible).toBe(false);
    expect(lines[0].userData.viewportEdgesOverlay).toBe(true);
    expect(lines[0].userData.editorOnly).toBe(true);
    expect(lines[0].userData.pickable).toBeUndefined();
  });

  it('are not created outside edit mode', () => {
    expect(outlines(buildRampGroup(false))).toHaveLength(0);
  });

  it('stay hidden when the editor-overlay visibility pass runs (level load, mode change)', () => {
    const group = buildRampGroup(true);
    const view = makeView(true);
    view.gameView = false;
    view.selectedActorIds = [];
    view._selectionHelpers = [];
    view._geometryFaceOverlays = [];
    view._actorMeshes = new Map([['ramp_1', { group }]]);
    view._applyEditorOverlayVisibility();
    expect(outlines(group)[0].visible).toBe(false);
  });

  it.each([
    ['lit', false],
    ['unlit', false],
    ['untextured', false],
    ['textured', false],
    ['solid-edges', true],
    ['wireframe', true],
  ])('in %s view the outline visible=%s, then restores', (mode, expected) => {
    const scene = new THREE.Scene();
    const group = buildRampGroup(true);
    scene.add(group);
    const line = outlines(group)[0];

    const state = applyDisplayMode(scene, [], mode);
    expect(line.visible).toBe(expected);
    restoreDisplayMode(state);
    expect(line.visible).toBe(false);
  });
});
