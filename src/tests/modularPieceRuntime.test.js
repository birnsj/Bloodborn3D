import * as THREE from 'three';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { Actor } from '../core/Actor.js';
import { World } from '../core/World.js';
import { ModularPieceComponent } from '../components/ModularPieceComponent.js';
import { createComponentFromJSON } from '../components/componentRegistry.js';
import { createPrefabFromActors, instantiatePrefab } from '../prefabs/prefabOps.js';
import { serializeLevel } from '../serialization/LevelSerializer.js';
import { deserializeLevel } from '../serialization/LevelDeserializer.js';
import { validateGeometryComponentPayload } from '../rules/geometryPayloadRules.js';
import { measureActorContentBoundsLocalEu } from '../rules/pivotEdit.js';
import { measureAssets } from '../materials/modularGridSpec.js';
import { createModularPieceGeometry } from '../runtime/modularPieceGeometry.js';
import { ModularPieceVisualMethods } from '../runtime/sceneView/modularPieceVisuals.js';
import { PhysicsWorld } from '../runtime/PhysicsWorld.js';
import { RAPIER } from '../runtime/physics/rapierModule.js';
import { PYRAMID } from './fixtures/modularPieceGeometry.js';
import { actorContentFingerprint } from '../runtime/actorVisualFingerprint.js';
import { assignModularPieceMaterial } from '../editor/history/modularPieceCommands.js';
import { HistoryStack } from '../editor/history/HistoryStack.js';

function pieceActor(partial, position = { x: 0, y: 0, z: 0 }) {
  const actor = new Actor({ name: 'Piece' });
  actor.transform.position = { ...position };
  actor.addComponent(new ModularPieceComponent(partial));
  return actor;
}

const pieceOf = (actor) => actor.getComponent('ModularPiece');

describe('modular piece component', () => {
  it('round-trips through JSON with derived dimensions, bounds and pivot', () => {
    const json = pieceActor({
      shape: 'arch',
      params: { width: 256, height: 256, depth: 32 },
      color: '#336699',
      grid: { measure: '1024' },
      naming: { auto: false },
    }).toJSON();
    const data = json.components[0];
    expect(data).toMatchObject({
      type: 'ModularPiece',
      version: 1,
      shape: 'arch',
      pivot: 'bottom-center',
      dimensionsEu: { x: 256, y: 256, z: 32 },
      boundsLocalEu: { min: { x: -128, y: 0, z: -16 }, max: { x: 128, y: 256, z: 16 } },
      color: '#336699',
      naming: { auto: false },
    });
    expect(data.grid).toMatchObject({ style: 'measure', measure: '1024', spacingEu: 25, texelsPerMeter: 1024 });
    const again = createComponentFromJSON(data);
    expect(again).toBeInstanceOf(ModularPieceComponent);
    expect(again.toJSON()).toEqual(data);
  });

  it('rebuilds its visual when a dimension or color changes', () => {
    const actor = pieceActor({ shape: 'box' });
    const before = actorContentFingerprint(actor);
    pieceOf(actor).color = '#ff0000';
    expect(actorContentFingerprint(actor)).not.toBe(before);
  });

  it('rejects unbuildable parameters on load', () => {
    const check = (patch) => validateGeometryComponentPayload({ type: 'ModularPiece', ...patch });
    expect(check({ shape: 'box', params: { width: 64 } })).toEqual([]);
    expect(check({ shape: 'box', params: { width: -1 } })[0].code).toBe('GEOMETRY_OUT_OF_RANGE');
    expect(check({ shape: 'box', params: { width: 'wide' } })[0].code).toBe('GEOMETRY_NOT_FINITE');
    expect(check({ shape: 'pyramid' })[0].code).toBe('GEOMETRY_UNSUPPORTED_VALUE');
    expect(check({ version: 2 })[0].code).toBe('GEOMETRY_UNSUPPORTED_VALUE');
    const level = serializeLevel(new World({ name: 'bad' }));
    level.actors = [pieceActor({ shape: 'box', params: { width: 0 } }).toJSON()];
    expect(() => deserializeLevel(level)).toThrow(/Width/);
  });

  it('places from a prefab with its bottom on the floor and survives a level save', () => {
    const source = new World({ name: 'src' });
    const actor = pieceActor({ shape: 'box', params: { width: 128, height: 256, depth: 32 } });
    source.addActor(actor);
    const { definition } = createPrefabFromActors(source, [actor.id], { name: 'Box_128x256x32' });

    const level = new World({ name: 'level' });
    const placed = instantiatePrefab(definition, level, { position: { x: 300, y: 0, z: -200 } });
    const instance = level.getActor(placed.rootActorIds[0]);
    const bounds = measureActorContentBoundsLocalEu(instance);
    expect(instance.transform.position.y + bounds.min.y).toBe(0);
    expect(bounds.size).toEqual({ x: 128, y: 256, z: 32 });

    const reopened = deserializeLevel(JSON.parse(JSON.stringify(serializeLevel(level))));
    const again = reopened.getActor(instance.id);
    expect(pieceOf(again).toJSON()).toEqual(pieceOf(instance).toJSON());
    expect(again.prefab.prefabId).toBe(definition.id);
  });

  it('builds meter geometry matching the stated size', () => {
    const geometry = createModularPieceGeometry({ shape: 'cylinder', params: { radius: 50, height: 200 } });
    const size = geometry.boundingBox.getSize(new THREE.Vector3());
    expect(size.x).toBeCloseTo(1, 4);
    expect(size.y).toBeCloseTo(2, 4);
    expect(geometry.boundingBox.min.y).toBeCloseTo(0, 4);
    expect(createModularPieceGeometry({ shape: 'box', params: { width: 0 } })).toBeNull();
  });
});

describe('modular piece material assignment', () => {
  it('assigns to selected pieces only, as an undoable edit', () => {
    const world = new World({ name: 'assign' });
    const piece = pieceActor({ materialId: 'mat_old', textureAssetId: 'tex_old' });
    const other = new Actor({ name: 'Other' });
    world.addActor(piece);
    world.addActor(other);
    const commands = [];
    const changed = assignModularPieceMaterial({
      world,
      actorIds: [piece.id, other.id],
      materialId: 'mat_new',
      executeCommand: (command) => { command.do(); commands.push(command); },
    });
    expect(changed).toBe(1);
    expect(pieceOf(piece)).toMatchObject({ materialId: 'mat_new', textureAssetId: null });
    commands[0].undo();
    expect(pieceOf(piece)).toMatchObject({ materialId: 'mat_old', textureAssetId: 'tex_old' });
  });

  it('takes one undo step for several pieces', () => {
    const world = new World({ name: 'assign-many' });
    const pieces = [pieceActor({ materialId: 'mat_a' }), pieceActor({ materialId: 'mat_b' })];
    pieces.forEach((piece) => world.addActor(piece));
    const history = new HistoryStack();
    const changed = assignModularPieceMaterial({
      world,
      actorIds: pieces.map((piece) => piece.id),
      materialId: 'mat_new',
      executeCommand: (command) => history.execute(command),
    });
    expect(changed).toBe(2);
    expect(history.undoStack).toHaveLength(1);
    history.undo();
    expect(pieces.map((piece) => pieceOf(piece).materialId)).toEqual(['mat_a', 'mat_b']);
    history.redo();
    expect(pieces.map((piece) => pieceOf(piece).materialId)).toEqual(['mat_new', 'mat_new']);
  });
});

describe('modular piece visuals', () => {
  const materialId = measureAssets({ measure: '2048' }).materialId;

  async function addVisual(comp, definition) {
    const group = new THREE.Group();
    const view = Object.assign(Object.create(ModularPieceVisualMethods.prototype), {
      editMode: false,
      maxAnisotropy: 8,
      assetResolver: { getMaterialDefinition: vi.fn(async () => definition) },
      _isActorVisualCurrent: () => true,
    });
    view._addModularPieceVisual(group, { id: 'a1' }, comp, 0);
    await vi.waitFor(() => expect(group.children[0].material.userData.bbMaterialId).toBe(definition.id));
    return group.children[0];
  }

  it('tints shared grid materials with the piece color', async () => {
    const comp = new ModularPieceComponent({ color: '#336699', materialId });
    const mesh = await addVisual(comp, { id: materialId, baseColor: '#ffffff' });
    expect(`#${mesh.material.color.getHexString()}`).toBe('#336699');
  });

  it('leaves a designer material untinted', async () => {
    const comp = new ModularPieceComponent({ color: '#336699', materialId: 'mat_brick' });
    const mesh = await addVisual(comp, { id: 'mat_brick', baseColor: '#ffffff' });
    expect(`#${mesh.material.color.getHexString()}`).toBe('#ffffff');
  });
});

describe('modular piece collision', () => {
  let physics;
  const world = new World({ name: 'physics' });
  const box = pieceActor({ shape: 'box', params: { width: 100, height: 100, depth: 100 } });
  const arch = pieceActor(
    { shape: 'arch', params: { width: 256, height: 256, depth: 32 } },
    { x: 1000, y: 0, z: 0 },
  );
  const corner = pieceActor({ shape: 'corner' }, { x: 2000, y: 0, z: 0 });
  const ghost = pieceActor({ shape: 'box', collidable: false }, { x: 3000, y: 0, z: 0 });
  const captured = pieceActor({ shape: 'custom', params: { geometry: PYRAMID } }, { x: 4000, y: 0, z: 0 });

  beforeAll(async () => {
    for (const actor of [box, arch, corner, ghost, captured]) world.addActor(actor);
    physics = new PhysicsWorld();
    await physics.init();
    physics.buildFromWorld(world);
    physics.world.step();
  });
  afterAll(() => physics.dispose());

  const hit = (x, y) => physics.world.castRay(
    new RAPIER.Ray({ x, y, z: -5 }, { x: 0, y: 0, z: 1 }),
    10,
    true,
  );

  it('gives every collidable piece convex colliders', () => {
    expect(physics.getColliderCount(box.id)).toBe(1);
    expect(physics.getColliderCount(arch.id)).toBeGreaterThan(2);
    expect(physics.getColliderCount(corner.id)).toBe(2);
    expect(physics.getColliderCount(ghost.id)).toBe(0);
    expect(physics.getColliderCount(captured.id)).toBe(1);
    expect(hit(40, 0.2)).toBeTruthy();
  });

  it('collides from the floor up and leaves the arch opening walkable', () => {
    expect(hit(0, 0.5)).toBeTruthy();
    expect(hit(0, 1.2)).toBeFalsy();
    expect(hit(10, 0.5)).toBeFalsy();
    expect(hit(10, 2.45)).toBeTruthy();
    expect(hit(10 + 1.1, 0.5)).toBeTruthy();
  });
});
