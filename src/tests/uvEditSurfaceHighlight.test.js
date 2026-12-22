import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { BOX_SURFACE_IDS } from '../geometry/surfaces.js';
import { PickingMethods } from '../runtime/sceneView/picking.js';

function makeFaceMesh(actorId) {
  const geometry = new THREE.BoxGeometry(1, 1, 1);
  const materials = BOX_SURFACE_IDS.map(() => new THREE.MeshBasicMaterial());
  const mesh = new THREE.Mesh(geometry, materials);
  mesh.userData.actorId = actorId;
  mesh.userData.pickable = true;
  mesh.userData.surfaceScheme = 'box';
  mesh.userData.surfaceIds = [...BOX_SURFACE_IDS];
  return mesh;
}

function makeView(actorId, mesh) {
  const view = Object.create(PickingMethods.prototype);
  const group = new THREE.Group();
  group.add(mesh);
  view._actorMeshes = new Map([[actorId, { group }]]);
  view.editMode = true;
  view.viewportColors = { selection: 0xffaa33 };
  view.selectedActorIds = [actorId];
  view.setSelection = () => {};
  view._showSelectionChrome = () => true;
  view._showEditorOverlays = () => true;
  return { view, group };
}

describe('UV rebuild keeps the face highlight', () => {
  it('relinks a stale meshUuid after the draw mesh is replaced', () => {
    const actorId = 'wall';
    const first = makeFaceMesh(actorId);
    const { view, group } = makeView(actorId, first);

    view.setSurfaceSelection({
      actorId,
      surfaceId: 'pz',
      meshUuid: first.uuid,
      faceIndex: 0,
    });
    expect(first.children.some((child) => child.name === 'SurfaceHighlight')).toBe(true);

    group.remove(first);
    first.geometry.dispose();
    const rebuilt = makeFaceMesh(actorId);
    group.add(rebuilt);

    view._refreshSurfaceHighlight();

    expect(view.selectedSurface.meshUuid).toBe(rebuilt.uuid);
    expect(rebuilt.children.some((child) => child.name === 'SurfaceHighlight')).toBe(true);
    expect(first.children.some((child) => child.name === 'SurfaceHighlight')).toBe(false);
  });

  it('does not pin a missing meshUuid onto every mesh that shares the surface id', () => {
    const actorId = 'stairs';
    const a = makeFaceMesh(actorId);
    const b = makeFaceMesh(actorId);
    const { view, group } = makeView(actorId, a);
    group.add(b);

    view.selectedSurfaces = [{
      actorId,
      surfaceId: 'pz',
      meshUuid: 'gone-mesh',
    }];
    view.selectedSurface = view.selectedSurfaces[0];
    view._refreshSurfaceHighlight();

    expect(view.selectedSurface.meshUuid).toBe('gone-mesh');
    expect(a.children.some((child) => child.name === 'SurfaceHighlight')).toBe(false);
    expect(b.children.some((child) => child.name === 'SurfaceHighlight')).toBe(false);
  });
});
