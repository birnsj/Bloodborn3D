import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { Actor } from '../core/Actor.js';
import { Transform } from '../core/Transform.js';
import { World } from '../core/World.js';
import { BrushComponent } from '../components/BrushComponent.js';
import { ConvexBrushComponent } from '../components/ConvexBrushComponent.js';
import { StaticMeshComponent } from '../components/StaticMeshComponent.js';
import { convertBrushToConvexGeometry } from '../geometry/convert.js';
import { authoredSnapVerticesWorld, weldUniquePoints } from '../geometry/snapVertices.js';
import { SnapHelperMethods } from '../runtime/sceneView/snapHelper.js';
import { PickingMethods } from '../runtime/sceneView/picking.js';

function installPickHost() {
  const host = {
    camera: new THREE.PerspectiveCamera(60, 1, 0.1, 200),
    renderer: {
      getSize(v) {
        v.set(800, 800);
        return v;
      },
      domElement: { clientWidth: 800, clientHeight: 800 },
    },
    _actorMeshes: new Map(),
    world: null,
    editMode: true,
    scene: new THREE.Scene(),
    snapVertexPickThresholdPx: 12,
    _isActorEditorVisible(actor) {
      return actor?.visible !== false;
    },
    pickSurface() {
      return null;
    },
  };
  host.camera.position.set(0, 4, 8);
  host.camera.lookAt(0, 0, 0);
  host.camera.updateMatrixWorld();
  for (const Source of [PickingMethods, SnapHelperMethods]) {
    for (const key of Object.getOwnPropertyNames(Source.prototype)) {
      if (key === 'constructor') continue;
      host[key] = Source.prototype[key];
    }
  }
  return host;
}

function addBrushEntry(host, actor, size) {
  const group = new THREE.Group();
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(size.x / 100, size.y / 100, size.z / 100));
  group.add(mesh);
  group.position.set(
    actor.transform.position.x / 100,
    actor.transform.position.y / 100,
    actor.transform.position.z / 100,
  );
  group.updateMatrixWorld(true);
  host._actorMeshes.set(actor.id, { actor, group, visualEpoch: 1 });
  host.scene.add(group);
}

describe('snappingHelperPick', () => {
  it('lists eight Brush corners from size', () => {
    const world = new World();
    const actor = new Actor({
      id: 'brush_a',
      transform: new Transform({ position: { x: 0, y: 50, z: 0 } }),
      components: [new BrushComponent({ id: 'c1', size: { x: 100, y: 100, z: 100 } })],
    });
    world.addActor(actor);
    const verts = authoredSnapVerticesWorld(actor, world);
    expect(verts).toHaveLength(8);
  });

  it('lists ConvexBrush geometry vertices', () => {
    const brush = new BrushComponent({
      id: 'cb',
      size: { x: 200, y: 100, z: 100 },
    });
    const temp = new Actor({
      id: 'cvx',
      transform: new Transform({ position: { x: 0, y: 50, z: 0 } }),
      components: [brush],
    });
    const converted = convertBrushToConvexGeometry(temp, brush);
    expect(converted.ok).toBe(true);
    const actor = new Actor({
      id: 'cvx',
      transform: new Transform({ position: { x: 0, y: 50, z: 0 } }),
      components: [new ConvexBrushComponent({
        id: 'cb',
        geometry: converted.geometry,
      })],
    });
    const world = new World();
    world.addActor(actor);
    const verts = authoredSnapVerticesWorld(actor, world);
    expect(verts.length).toBe(converted.geometry.vertices.length);
    expect(verts.length).toBeGreaterThanOrEqual(8);
  });

  it('welds StaticMesh unique verts from the live group', () => {
    const host = installPickHost();
    const world = new World();
    host.world = world;
    const actor = new Actor({
      id: 'mesh_a',
      transform: new Transform({ position: { x: 0, y: 0, z: 0 } }),
      components: [new StaticMeshComponent({ id: 'sm', assetId: 'mesh_box' })],
    });
    world.addActor(actor);
    const group = new THREE.Group();
    const geom = new THREE.BoxGeometry(1, 1, 1);
    group.add(new THREE.Mesh(geom));
    group.add(new THREE.Mesh(geom));
    group.updateMatrixWorld(true);
    host._actorMeshes.set(actor.id, { actor, group, visualEpoch: 1 });
    const verts = host.listSnapVerticesForActor(actor.id);
    expect(verts.length).toBe(8);
    expect(weldUniquePoints(verts.map((v) => v.world))).toHaveLength(8);
  });

  it('skips hidden actors', () => {
    const host = installPickHost();
    const world = new World();
    host.world = world;
    const actor = new Actor({
      id: 'hidden_brush',
      visible: false,
      transform: new Transform({ position: { x: 0, y: 50, z: 0 } }),
      components: [new BrushComponent({ id: 'c1', size: { x: 100, y: 100, z: 100 } })],
    });
    world.addActor(actor);
    addBrushEntry(host, actor, { x: 100, y: 100, z: 100 });
    expect(host.listSnapVerticesForActor(actor.id)).toEqual([]);
  });
});
