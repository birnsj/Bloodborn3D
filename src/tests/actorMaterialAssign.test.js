/**
 * Whole-object material assign covers every face; Surface / drop-on-face stay per-poly.
 */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { actorMaterialAssignPatch } from '../editor/actorMaterialAssign.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

function src(rel) {
  return readFileSync(path.join(root, 'src', rel), 'utf8');
}

describe('actor material assign', () => {
  it('clears per-face overrides so every face uses the actor material', () => {
    expect(actorMaterialAssignPatch('mat_hall_wood')).toEqual({
      materialId: 'mat_hall_wood',
      faceMaterials: null,
    });
    expect(actorMaterialAssignPatch('')).toEqual({
      materialId: null,
      faceMaterials: null,
    });
    expect(actorMaterialAssignPatch(null)).toEqual({
      materialId: null,
      faceMaterials: null,
    });
  });

  it('Details actor Material dropdowns write the whole-object patch', () => {
    const files = [
      'editor/details/BrushMaterialDetailsSection.jsx',
      'editor/details/RampDetailsSection.jsx',
      'editor/details/StairDetailsSection.jsx',
      'editor/details/ColumnDetailsSection.jsx',
      'editor/details/ArchDetailsSection.jsx',
      'editor/details/CurvedWallDetailsSection.jsx',
    ];
    for (const rel of files) {
      expect(src(rel), rel).toMatch(/actorMaterialAssignPatch/);
    }
  });

  it('object assign and Surface drop stay on their own write paths', () => {
    const materials = src('editor/provider/useSurfaceMaterials.js');
    expect(materials).toMatch(/dressStructuralActor\(actor, patch\)/);
    expect(materials).toMatch(/actorMaterialAssignPatch\(materialId\)/);

    const drop = src('editor/viewport/canvasDropHandlers.js');
    expect(drop).toMatch(/tool === 'surface'/);
    expect(drop).toMatch(/assignSelectedSurfaceMaterial\(id, hit\)/);
    expect(drop).toMatch(/Applied material to object/);
  });
});
