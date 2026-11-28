import { describe, expect, it } from 'vitest';
import {
  buildTextureLibraryDisplay,
  deleteTextureCategory,
  insertTextureCategory,
  normalizeTextureLibrary,
  placeInTextureLibraryOrder,
  renameTextureCategory,
  setTextureCategoryIconColor,
} from '../assets/textureLibraryLayout.js';

const texs = (ids) => ids.map((id) => ({ id, name: id }));

describe('textureLibraryLayout', () => {
  it('auto-groups textures by folder when no categories claim them', () => {
    const assets = [
      { id: 'tex_a', name: 'A', folder: 'Textures/Brick' },
      { id: 'tex_b', name: 'B', folder: 'Textures' },
      { id: 'tex_c', name: 'C', folder: 'Textures/Brick' },
    ];
    const { nodes } = buildTextureLibraryDisplay(
      { itemOrder: ['tex_a', 'tex_b', 'tex_c'], categories: {} },
      assets,
    );
    expect(nodes.every((n) => n.kind === 'folder')).toBe(true);
    expect(nodes.find((n) => n.name === 'Textures/Brick')?.children.map((a) => a.id))
      .toEqual(['tex_a', 'tex_c']);
  });

  it('treats categories as section headers over following textures', () => {
    const withCat = insertTextureCategory(
      { itemOrder: ['tex_a', 'tex_b', 'tex_c'], categories: {} },
      { id: 'tcat_stone', name: 'Stone', afterId: 'tex_a' },
    );
    const laid = placeInTextureLibraryOrder(withCat.layout, ['tex_b'], {
      targetId: 'tcat_stone',
      edge: 'into',
    });
    const assets = texs(['tex_a', 'tex_b', 'tex_c']).map((t) => ({ ...t, folder: 'Textures' }));
    const { nodes } = buildTextureLibraryDisplay(laid, assets);
    const stone = nodes.find((n) => n.id === 'tcat_stone');
    expect(stone?.kind).toBe('category');
    expect(stone.children.map((a) => a.id)).toContain('tex_b');
    expect(nodes.find((n) => n.kind === 'folder')?.children.map((a) => a.id)).toContain('tex_a');
  });

  it('deletes category header without removing textures', () => {
    let layout = {
      itemOrder: ['tcat_x', 'tex_a', 'tex_b'],
      categories: { tcat_x: { name: 'Group' } },
    };
    layout = deleteTextureCategory(layout, 'tcat_x');
    const normalized = normalizeTextureLibrary(layout, ['tex_a', 'tex_b']);
    expect(normalized.categories.tcat_x).toBeUndefined();
    expect(normalized.itemOrder).toEqual(['tex_a', 'tex_b']);
  });

  it('inserts new textures before the first category during normalize', () => {
    const withCat = normalizeTextureLibrary(
      {
        itemOrder: ['tex_old', 'tcat_paint', 'tex_in_cat'],
        categories: { tcat_paint: { name: 'Paint' } },
      },
      ['tex_old', 'tex_in_cat', 'tex_new'],
    );
    expect(withCat.itemOrder).toEqual(['tex_old', 'tex_new', 'tcat_paint', 'tex_in_cat']);
  });

  it('renames and stores category icon colors', () => {
    let layout = insertTextureCategory(
      { itemOrder: ['tex_a'], categories: {} },
      { id: 'tcat_paint', name: 'Paint' },
    ).layout;
    layout = renameTextureCategory(layout, 'tcat_paint', 'Albedo');
    layout = setTextureCategoryIconColor(layout, 'tcat_paint', '#AABBCC');
    const normalized = normalizeTextureLibrary(layout, ['tex_a']);
    expect(normalized.categories.tcat_paint.name).toBe('Albedo');
    expect(normalized.categories.tcat_paint.iconColor).toBe('#aabbcc');
  });
});
