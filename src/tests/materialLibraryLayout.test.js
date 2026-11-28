import { describe, expect, it } from 'vitest';
import { flattenLibraryFolderNodes } from '../assets/libraryFolderGroups.js';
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
  it('auto-groups materials by folder when no categories claim them', () => {
    const assets = [
      { id: 'mat_a', name: 'A', folder: 'Materials/Stone' },
      { id: 'mat_b', name: 'B', folder: 'Materials/Wood' },
      { id: 'mat_c', name: 'C', folder: 'Materials/Stone' },
    ];
    const { nodes } = buildMaterialLibraryDisplay(
      { itemOrder: ['mat_a', 'mat_b', 'mat_c'], categories: {} },
      assets,
    );
    expect(nodes.every((n) => n.kind === 'folder')).toBe(true);
    const stone = nodes.find((n) => n.name === 'Materials/Stone');
    expect(stone.children.map((a) => a.id)).toEqual(['mat_a', 'mat_c']);
    expect(nodes.find((n) => n.name === 'Materials/Wood')?.children.map((a) => a.id))
      .toEqual(['mat_b']);
  });

  it('Show All flattens folders but keeps categories', () => {
    const assets = [
      { id: 'mat_a', name: 'A', folder: 'Materials/Stone' },
      { id: 'mat_b', name: 'B', folder: 'Materials/Wood' },
    ];
    const withCat = insertMaterialCategory(
      { itemOrder: ['mat_a', 'mat_b'], categories: {} },
      { id: 'mcat_x', name: 'Custom', afterId: 'mat_a' },
    );
    const laid = placeInMaterialLibraryOrder(withCat.layout, ['mat_b'], {
      targetId: 'mcat_x',
      edge: 'into',
    });
    const { nodes } = buildMaterialLibraryDisplay(laid, assets);
    const flat = flattenLibraryFolderNodes(nodes, 'material');
    expect(flat.some((n) => n.kind === 'folder')).toBe(false);
    expect(flat.find((n) => n.kind === 'material' && n.asset.id === 'mat_a')).toBeTruthy();
    expect(flat.find((n) => n.id === 'mcat_x')?.children.map((a) => a.id)).toContain('mat_b');
  });

  it('treats categories as section headers over following materials', () => {
    const withCat = insertMaterialCategory(
      { itemOrder: ['mat_a', 'mat_b', 'mat_c'], categories: {} },
      { id: 'mcat_stone', name: 'Stone', afterId: 'mat_a' },
    );
    const laid = placeInMaterialLibraryOrder(withCat.layout, ['mat_b'], {
      targetId: 'mcat_stone',
      edge: 'into',
    });
    const assets = mats(['mat_a', 'mat_b', 'mat_c']).map((m) => ({ ...m, folder: 'Materials' }));
    const { nodes } = buildMaterialLibraryDisplay(laid, assets);
    const stone = nodes.find((n) => n.id === 'mcat_stone');
    expect(stone?.kind).toBe('category');
    expect(stone.children.map((a) => a.id)).toContain('mat_b');
    const folder = nodes.find((n) => n.kind === 'folder');
    expect(folder?.children.map((a) => a.id)).toContain('mat_a');
    expect(folder?.children.map((a) => a.id)).not.toContain('mat_b');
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

  it('inserts new materials before the first category during normalize', () => {
    const noCats = normalizeMaterialLibrary(
      { itemOrder: ['mat_old'], categories: {} },
      ['mat_old', 'mat_new'],
    );
    expect(noCats.itemOrder).toEqual(['mat_old', 'mat_new']);

    const withCat = normalizeMaterialLibrary(
      {
        itemOrder: ['mat_old', 'mcat_paint', 'mat_in_cat'],
        categories: { mcat_paint: { name: 'Paint' } },
      },
      ['mat_old', 'mat_in_cat', 'mat_new'],
    );
    expect(withCat.itemOrder).toEqual(['mat_old', 'mat_new', 'mcat_paint', 'mat_in_cat']);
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
