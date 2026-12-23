import { describe, expect, it } from 'vitest';
import { Actor } from '../core/Actor.js';
import { BrushComponent } from '../components/BrushComponent.js';
import { duplicateActors } from '../runtime/brushFactory.js';

function crateLike() {
  const actor = new Actor({
    name: 'Crate',
    transform: { position: { x: 100, y: 55, z: -310 } },
  });
  actor.addComponent(new BrushComponent({ size: { x: 70, y: 70, z: 70 } }));
  return actor;
}

describe('duplicate placement', () => {
  it('keeps a brush on the same placement and offsets one grid cell on X', () => {
    const source = crateLike();
    const [copy] = duplicateActors([source], {
      offset: { x: 50, y: 0, z: 0 },
      gridSize: 50,
    });
    expect(copy.transform.position).toEqual({ x: 150, y: 55, z: -310 });
  });

  it('keeps the source placement when Alt-drag duplicates with no offset', () => {
    const source = crateLike();
    const [copy] = duplicateActors([source], {
      offset: { x: 0, y: 0, z: 0 },
      gridSize: 50,
    });
    expect(copy.transform.position).toEqual({ x: 100, y: 55, z: -310 });
  });

  it('keeps a prop pivot height when duplicating', () => {
    const source = new Actor({
      name: 'Spawn',
      transform: { position: { x: -300, y: 20, z: 280 } },
    });
    const [copy] = duplicateActors([source], {
      offset: { x: 50, y: 0, z: 0 },
      gridSize: 50,
    });
    expect(copy.transform.position).toEqual({ x: -250, y: 20, z: 280 });
  });
});
