import { describe, expect, it } from 'vitest';
import { visiblePawnNodeIds } from '../editor/characters/pawnHierarchySearch.js';

const hierarchy = {
  nodes: [
    { id: 'root', name: 'Pawn', parentId: null },
    { id: 'mesh', name: 'Mesh', parentId: 'root' },
    { id: 'attachments', name: 'Attachments', parentId: 'root' },
    { id: 'hand', name: 'Right Hand', parentId: 'attachments' },
  ],
};

describe('pawn hierarchy search', () => {
  it('returns null when the query is empty so the full tree stays visible', () => {
    expect(visiblePawnNodeIds(hierarchy, '')).toBeNull();
  });

  it('keeps a match and its parents', () => {
    const ids = visiblePawnNodeIds(hierarchy, 'hand');
    expect([...ids].sort()).toEqual(['attachments', 'hand', 'root']);
  });
});
