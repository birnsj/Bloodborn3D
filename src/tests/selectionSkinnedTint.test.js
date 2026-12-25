/**
 * Selected characters and skinned meshes get the yellow object tint on the body.
 * The overlay skins with the source so it follows the posed mesh, including
 * 0.01-scale armatures.
 */
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { SceneView } from '../runtime/SceneView.js';
import { stampViewportDisplayContent } from '../runtime/viewport/viewportDisplay.js';
import { createNpcCharacterMarker } from '../runtime/sceneView/npcCharacterMarker.js';

function makeView() {
  const view = Object.create(SceneView.prototype);
  view.viewportColors = { selection: 0xffcc33 };
  view.selectionHighlightOpacity = 0.5;
  view._showSelectionChrome = () => true;
  view._objectHighlightOverlays = [];
  view._clearObjectHighlights = SceneView.prototype._clearObjectHighlights;
  view._addObjectHighlight = SceneView.prototype._addObjectHighlight;
  view._createObjectHighlightOverlay = SceneView.prototype._createObjectHighlightOverlay;
  return view;
}

function makeSkinnedBody() {
  const geometry = new THREE.BoxGeometry(1, 1.7, 0.4);
  const mesh = new THREE.SkinnedMesh(geometry, new THREE.MeshStandardMaterial({ color: 0x445566 }));
  const bone = new THREE.Bone();
  mesh.add(bone);
  mesh.bind(new THREE.Skeleton([bone]));
  mesh.scale.setScalar(0.01);
  mesh.userData.pickable = true;
  mesh.userData.editorOnly = true;
  mesh.userData.bbCharacterPreview = true;
  stampViewportDisplayContent(mesh);
  return mesh;
}

describe('selection tint on characters and skinned meshes', () => {
  it('builds a SkinnedMesh overlay that shares the source skeleton and bind matrix', () => {
    const view = makeView();
    const group = new THREE.Group();
    const body = makeSkinnedBody();
    group.add(body);

    view._addObjectHighlight(group);

    expect(view._objectHighlightOverlays).toHaveLength(1);
    const overlay = view._objectHighlightOverlays[0];
    expect(overlay.isSkinnedMesh).toBe(true);
    expect(overlay.parent).toBe(body);
    expect(overlay.skeleton).toBe(body.skeleton);
    expect(overlay.bindMode).toBe(body.bindMode);
    expect(overlay.bindMatrix.equals(body.bindMatrix)).toBe(true);
    expect(overlay.material.color.getHex()).toBe(0xffcc33);
    expect(overlay.userData.bbSelectionChrome).toBe(true);
  });

  it('still uses a regular Mesh overlay for unskinned pickable meshes', () => {
    const view = makeView();
    const group = new THREE.Group();
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(1, 1, 1),
      new THREE.MeshStandardMaterial(),
    );
    mesh.userData.pickable = true;
    group.add(mesh);

    view._addObjectHighlight(group);

    expect(view._objectHighlightOverlays).toHaveLength(1);
    expect(view._objectHighlightOverlays[0].isSkinnedMesh).toBeFalsy();
    expect(view._objectHighlightOverlays[0].isMesh).toBe(true);
  });

  it('tints the NpcCharacter placeholder marker while the body is loading', () => {
    const view = makeView();
    const group = new THREE.Group();
    const marker = createNpcCharacterMarker();
    marker.traverse((obj) => {
      obj.userData.actorId = 'npc';
      obj.userData.pickable = true;
      obj.userData.editorOnly = true;
      obj.userData.bbCharacterPreview = true;
    });
    group.add(marker);

    view._addObjectHighlight(group);

    expect(view._objectHighlightOverlays.length).toBeGreaterThan(0);
    expect(view._objectHighlightOverlays[0].parent).toBe(marker);
  });
});
