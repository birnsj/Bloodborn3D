import { describe, expect, it } from 'vitest';
import { Actor } from '../core/Actor.js';
import { Transform } from '../core/Transform.js';
import { World } from '../core/World.js';
import { BrushComponent } from '../components/BrushComponent.js';
import {
  brushBoxCornersLocal,
  lockedAxisForView,
  worldDeltaToMeet,
} from '../geometry/snapVertices.js';
import { planVertexSnap, rotateActorsAroundPivot } from '../editor/snappingHelper/vertexSnap.js';
import { getWorldTransform } from '../core/hierarchy.js';
import { getContentWorldMatrix } from '../core/contentOffset.js';
import { mat4TransformPoint } from '../core/math3d.js';

function makeBrush(id, position, size = { x: 100, y: 100, z: 100 }) {
  return new Actor({
    id,
    name: id,
    transform: new Transform({ position }),
    components: [new BrushComponent({ id: `comp_${id}`, size })],
  });
}

describe('snappingHelper', () => {
  it('meet delta is target minus source', () => {
    expect(worldDeltaToMeet(
      { x: 10, y: 20, z: 30 },
      { x: 40, y: 5, z: 30 },
    )).toEqual({ x: 30, y: -15, z: 0 });
  });

  it('2D mode drops the view-depth axis', () => {
    expect(lockedAxisForView('top')).toBe('y');
    expect(lockedAxisForView('perspective')).toBe('y');
    expect(lockedAxisForView('front')).toBe('z');
    expect(lockedAxisForView('left')).toBe('x');
    const delta = worldDeltaToMeet(
      { x: 0, y: 10, z: 0 },
      { x: 25, y: 80, z: 5 },
      { twoD: true, lockedAxis: lockedAxisForView('top') },
    );
    expect(delta).toEqual({ x: 25, y: 0, z: 5 });
  });

  it('multi-select keeps relative offsets', () => {
    const world = new World();
    const a = makeBrush('a', { x: 0, y: 50, z: 0 });
    const b = makeBrush('b', { x: 200, y: 50, z: 0 });
    world.addActor(a);
    world.addActor(b);
    const plan = planVertexSnap({
      world,
      selectedIds: ['a', 'b'],
      source: { actorId: 'a', world: { x: 50, y: 100, z: 50 } },
      target: { actorId: 'wall', world: { x: 80, y: 100, z: 50 } },
    });
    expect(plan.ok).toBe(true);
    expect(plan.changes).toHaveLength(2);
    const afterA = plan.changes.find((c) => c.actorId === 'a').after.position;
    const afterB = plan.changes.find((c) => c.actorId === 'b').after.position;
    expect(afterA).toEqual({ x: 30, y: 50, z: 0 });
    expect(afterB).toEqual({ x: 230, y: 50, z: 0 });
    expect(afterB.x - afterA.x).toBe(200);
    expect(a.transform.position.x).toBe(0);
  });

  it('uses the live source vertex after the actor moves back', () => {
    const world = new World();
    const a = makeBrush('a', { x: 30, y: 50, z: 0 });
    world.addActor(a);
    const plan = planVertexSnap({
      world,
      selectedIds: ['a'],
      source: {
        actorId: 'a',
        local: { x: 50, y: 50, z: 50 },
        world: { x: 999, y: 100, z: 50 },
      },
      target: { actorId: 'wall', world: { x: 90, y: 100, z: 50 } },
    });
    expect(plan.ok).toBe(true);
    expect(plan.delta).toEqual({ x: 10, y: 0, z: 0 });
    expect(plan.changes[0].after.position).toEqual({ x: 40, y: 50, z: 0 });
  });

  it('refuses a locked source', () => {
    const world = new World();
    const a = makeBrush('a', { x: 0, y: 50, z: 0 });
    a.locked = true;
    world.addActor(a);
    const plan = planVertexSnap({
      world,
      selectedIds: ['a'],
      source: { actorId: 'a', world: { x: 50, y: 100, z: 50 } },
      target: { actorId: 'wall', world: { x: 0, y: 100, z: 50 } },
      isLocked: (actor) => Boolean(actor.locked),
    });
    expect(plan.ok).toBe(false);
    expect(plan.code).toBe('LOCKED_SOURCE');
  });

  it('lists eight Brush box corners', () => {
    expect(brushBoxCornersLocal({ x: 100, y: 40, z: 20 })).toHaveLength(8);
  });

  it('rotates around a temporary pivot so the pivot vertex stays put', () => {
    const world = new World();
    const a = makeBrush('a', { x: 0, y: 50, z: 0 });
    world.addActor(a);
    const pivot = { x: 50, y: 100, z: 50 };
    const start = getWorldTransform(a, world);
    rotateActorsAroundPivot(world, ['a'], new Map([['a', start]]), pivot, 'y', 90);
    const next = getWorldTransform(a, world);
    expect(next.rotation.y).toBeCloseTo(90, 5);
    const corner = mat4TransformPoint(getContentWorldMatrix(a, world), { x: 50, y: 50, z: 50 });
    expect(corner.x).toBeCloseTo(pivot.x, 4);
    expect(corner.y).toBeCloseTo(pivot.y, 4);
    expect(corner.z).toBeCloseTo(pivot.z, 4);
    expect(next.position).not.toEqual(start.position);
  });
});
