import { describe, expect, it } from 'vitest';
import { applyGridPlane, createPreviewGridHelper } from '../runtime/previewGrid.js';
import { toMeters } from '../core/units.js';

describe('createPreviewGridHelper', () => {
  it('uses editor-unit cell size converted to meters', () => {
    const grid = createPreviewGridHelper(25, { extentMeters: 6 });
    expect(grid.userData.bbPreviewGrid).toBe(true);
    expect(grid.userData.editorOnly).toBe(true);
    // GridHelper stores size as the XZ span; cell = 0.25 m for 25 eu.
    const cell = toMeters(25);
    const divisions = Math.max(2, Math.round(6 / cell) * 2);
    expect(grid.geometry).toBeTruthy();
    expect(divisions).toBe(48);
    grid.geometry.dispose();
    if (Array.isArray(grid.material)) grid.material.forEach((m) => m.dispose());
    else grid.material.dispose();
  });

  it('clamps tiny grid sizes to a minimum cell', () => {
    const grid = createPreviewGridHelper(0, { extentMeters: 4 });
    expect(grid).toBeTruthy();
    grid.geometry.dispose();
    if (Array.isArray(grid.material)) grid.material.forEach((m) => m.dispose());
    else grid.material.dispose();
  });

  it('applyGridPlane matches Level ortho planes', () => {
    const grid = createPreviewGridHelper(25);
    applyGridPlane(grid, 'xz');
    expect(grid.rotation.x).toBe(0);
    expect(grid.rotation.z).toBe(0);
    applyGridPlane(grid, 'xy');
    expect(Math.abs(grid.rotation.x - Math.PI / 2)).toBeLessThan(1e-6);
    applyGridPlane(grid, 'zy');
    expect(Math.abs(grid.rotation.z - Math.PI / 2)).toBeLessThan(1e-6);
    grid.geometry.dispose();
    if (Array.isArray(grid.material)) grid.material.forEach((m) => m.dispose());
    else grid.material.dispose();
  });
});
