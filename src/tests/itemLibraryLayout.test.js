import { describe, expect, it } from 'vitest';
import {
  buildItemLibraryDisplay,
  insertItemCategory,
  normalizeItemLibrary,
  placeInItemLibraryOrder,
} from '../assets/itemLibraryLayout.js';

describe('itemLibraryLayout', () => {
  it('normalizes and groups items under categories', () => {
    const layout = normalizeItemLibrary({
      itemOrder: ['a', 'ccat_1', 'b'],
      categories: { ccat_1: { name: 'Heroes' } },
    }, ['a', 'b']);
    expect(layout.itemOrder).toEqual(['a', 'ccat_1', 'b']);
    const { nodes } = buildItemLibraryDisplay(layout, [
      { id: 'a', name: 'Alpha' },
      { id: 'b', name: 'Beta' },
    ]);
    expect(nodes[0]).toMatchObject({ kind: 'item', item: { id: 'a' } });
    expect(nodes[1]).toMatchObject({ kind: 'category', name: 'Heroes' });
    expect(nodes[1].children).toHaveLength(1);
    expect(nodes[1].children[0].id).toBe('b');
  });

  it('inserts categories and places items into them', () => {
    let layout = normalizeItemLibrary({}, ['x']);
    const inserted = insertItemCategory(layout, { name: 'Locomotion', prefix: 'acat' });
    layout = inserted.layout;
    expect(layout.categories[inserted.id].name).toBe('Locomotion');
    layout = placeInItemLibraryOrder(layout, ['x'], { targetId: inserted.id, edge: 'into' });
    const { nodes } = buildItemLibraryDisplay(layout, [{ id: 'x', name: 'Run' }]);
    const cat = nodes.find((n) => n.kind === 'category');
    expect(cat.children[0].id).toBe('x');
  });
});
