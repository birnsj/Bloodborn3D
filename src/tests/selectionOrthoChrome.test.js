/**
 * Selection tint / bounds must include stamped edit content (NpcCharacter) and
 * stay drawable in ortho wireframe panes (shared scissor scene).
 */
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { SceneView } from '../runtime/SceneView.js';
import { stampViewportDisplayContent } from '../runtime/viewport/viewportDisplay.js';

function makeView() {
  const view = Object.create(SceneView.prototype);
  view.viewportColors = { selection: 0xffcc33 };
  view.selectionHighlightOpacity = 0.5;
  view._showSelectionChrome = () => true;
  view._objectHighlightOverlays = [];
  view._clearObjectHighlights = SceneView.prototype._clearObjectHighlights;
  view._addObjectHighlight = SceneView.prototype._addObjectHighlight;
  view._selectionBoundsForEntry = SceneView.prototype._selectionBoundsForEntry;
  return view;
}

describe('selection chrome for stamped content / ortho wireframe', () => {
  it('tints viewportDisplayContent meshes and skips plain editor helpers', () => {
    const view = makeView();
    const group = new THREE.Group();
    const content = new THREE.Mesh(
      new THREE.BoxGeometry(2, 2, 2),
      new THREE.MeshStandardMaterial({ color: 0x224466 }),
    );
    content.userData.editorOnly = true;
    content.userData.pickable = true;
    stampViewportDisplayContent(content);
    const helper = new THREE.Mesh(
      new THREE.BoxGeometry(0.2, 0.2, 0.2),
      new THREE.MeshBasicMaterial(),
    );
    helper.userData.editorOnly = true;
    helper.userData.pickable = true;
    group.add(content, helper);

    view._addObjectHighlight(group);

    expect(view._objectHighlightOverlays).toHaveLength(1);
    expect(view._objectHighlightOverlays[0].parent).toBe(content);
    expect(helper.children.some((c) => c.userData?.bbSelectionChrome)).toBe(false);
  });

  it('includes viewportDisplayContent in selection bounds', () => {
    const view = makeView();
    const group = new THREE.Group();
    const content = new THREE.Mesh(
      new THREE.BoxGeometry(4, 4, 4),
      new THREE.MeshStandardMaterial(),
    );
    content.userData.editorOnly = true;
    stampViewportDisplayContent(content);
    group.add(content);

    const box = view._selectionBoundsForEntry({ group });
    expect(box).toBeTruthy();
    expect(box.isEmpty()).toBe(false);
    const size = new THREE.Vector3();
    box.getSize(size);
    expect(size.x).toBeGreaterThan(3);
  });
});
