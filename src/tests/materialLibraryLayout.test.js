import { describe, expect, it } from 'vitest';
import {
  buildMaterialLibraryDisplay,
  deleteMaterialCategory,
  insertMaterialCategory,
  normalizeMaterialLibrary,
  placeInMaterialLibraryOrder,
  renameMaterialCategory,
  setMaterialCategoryIconColor,
} from '../assets/materialLibraryLayout.js';

const mats = (ids) => ids.map((id) => ({ id, name: id }));

describe('materialLibraryLayout', () => {
  it('treats categories as section headers over following materials', () => {
    const withCat = insertMaterialCategory(
      { itemOrder: ['mat_a', 'mat_b', 'mat_c'], categories: {} },
      { id: 'mcat_stone', name: 'Stone', afterId: 'mat_a' },
    );
    const laid = placeInMaterialLibraryOrder(withCat.layout, ['mat_b'], {
      targetId: 'mcat_stone',
      edge: 'into',
    });
    const { nodes } = buildMaterialLibraryDisplay(laid, mats(['mat_a', 'mat_b', 'mat_c']));
    const stone = nodes.find((n) => n.id === 'mcat_stone');
    expect(stone?.kind).toBe('category');
    expect(stone.children.map((a) => a.id)).toContain('mat_b');
    expect(nodes.find((n) => n.kind === 'material' && n.asset.id === 'mat_a')).toBeTruthy();
  });

  it('deletes category header without removing materials', () => {
    let layout = {
      itemOrder: ['mcat_x', 'mat_a', 'mat_b'],
      categories: { mcat_x: { name: 'Group' } },
    };
    layout = deleteMaterialCategory(layout, 'mcat_x');
    const normalized = normalizeMaterialLibrary(layout, ['mat_a', 'mat_b']);
    expect(normalized.categories.mcat_x).toBeUndefined();
    expect(normalized.itemOrder).toEqual(['mat_a', 'mat_b']);
  });

  it('appends new materials during normalize', () => {
    const normalized = normalizeMaterialLibrary(
      { itemOrder: ['mat_old'], categories: {} },
      ['mat_old', 'mat_new'],
    );
    expect(normalized.itemOrder).toContain('mat_new');
  });

  it('renames and stores category icon colors', () => {
    let layout = insertMaterialCategory(
      { itemOrder: ['mat_a'], categories: {} },
      { id: 'mcat_paint', name: 'Paint' },
    ).layout;
    layout = renameMaterialCategory(layout, 'mcat_paint', 'Metals');
    layout = setMaterialCategoryIconColor(layout, 'mcat_paint', '#AABBCC');
    const normalized = normalizeMaterialLibrary(layout, ['mat_a']);
    expect(normalized.categories.mcat_paint.name).toBe('Metals');
    expect(normalized.categories.mcat_paint.iconColor).toBe('#aabbcc');
    const { nodes } = buildMaterialLibraryDisplay(normalized, mats(['mat_a']));
    expect(nodes.find((n) => n.id === 'mcat_paint')?.iconColor).toBe('#aabbcc');
    layout = setMaterialCategoryIconColor(layout, 'mcat_paint', null);
    expect(normalizeMaterialLibrary(layout, ['mat_a']).categories.mcat_paint.iconColor)
      .toBeUndefined();
  });

  it('drops missing materials and keeps orphan categories in order', () => {
    const normalized = normalizeMaterialLibrary(
      {
        itemOrder: ['mcat_keep', 'mat_gone', 'mat_a'],
        categories: { mcat_keep: { name: 'Keep' }, mcat_orphan: { name: 'Orphan' } },
      },
      ['mat_a'],
    );
    expect(normalized.itemOrder).toEqual(['mcat_keep', 'mat_a', 'mcat_orphan']);
    expect(normalized.categories.mcat_orphan.name).toBe('Orphan');
  });
});
