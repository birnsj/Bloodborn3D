import { describe, expect, it } from 'vitest';
import { filterLibraryItems } from '../editor/library/libraryListSearch.js';

const items = [
  { id: 'walk', name: 'Walk' },
  { id: 'run', name: 'Run' },
  { id: 'idle', name: 'Idle' },
];

const library = {
  itemOrder: ['cat_move', 'walk', 'run', 'idle'],
  categories: { cat_move: { name: 'Movement' } },
};

describe('library list search', () => {
  it('returns every item when the query is empty', () => {
    expect(filterLibraryItems(library, items, '')).toEqual(items);
  });

  it('keeps items whose name matches', () => {
    expect(filterLibraryItems(library, items, 'ru').map((item) => item.id)).toEqual(['run']);
  });

  it('keeps every item in a category whose name matches', () => {
    expect(filterLibraryItems(library, items, 'movement').map((item) => item.id).sort())
      .toEqual(['idle', 'run', 'walk']);
  });
});
