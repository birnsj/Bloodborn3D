import { describe, it, expect } from 'vitest';
import { World } from '../core/World.js';
import { Actor } from '../core/Actor.js';
import { BrushComponent } from '../components/BrushComponent.js';
import { countMaterialUsages, materialNeedsForkForFaceEdit } from '../rules/materialUsage.js';

function wall(id, { materialId = null, faceMaterials = null } = {}) {
  const a = new Actor({ id, name: id });
  a.addComponent(new BrushComponent({
    size: { x: 20, y: 300, z: 600 },
    materialId,
    faceMaterials,
  }));
  return a;
}

describe('materialUsage', () => {
  it('counts actor materialId and faceMaterials slots', () => {
    const world = new World();
    world.addActor(wall('a', { materialId: 'mat_shared' }));
    world.addActor(wall('b', {
      materialId: 'mat_other',
      faceMaterials: { pz: 'mat_shared', px: 'mat_trim' },
    }));
    expect(countMaterialUsages(world, 'mat_shared')).toBe(2);
    expect(countMaterialUsages(world, 'mat_trim')).toBe(1);
    expect(countMaterialUsages(world, 'mat_missing')).toBe(0);
    expect(materialNeedsForkForFaceEdit(world, 'mat_shared')).toBe(true);
    expect(materialNeedsForkForFaceEdit(world, 'mat_trim')).toBe(false);
  });

  it('returns 0 for empty world or blank id', () => {
    expect(countMaterialUsages(null, 'mat_a')).toBe(0);
    expect(countMaterialUsages(new World(), null)).toBe(0);
    expect(materialNeedsForkForFaceEdit(new World(), 'mat_a')).toBe(false);
  });
});
