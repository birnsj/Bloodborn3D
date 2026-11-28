import { describe, expect, it } from 'vitest';
import {
  buildFolderGroupNodes,
  flattenLibraryFolderNodes,
} from '../assets/libraryFolderGroups.js';

describe('libraryFolderGroups', () => {
  it('groups remaining assets by folder with stable order', () => {
    const orderIndex = new Map([
      ['tex_b', 0],
      ['tex_a', 1],
      ['tex_c', 2],
    ]);
    const nodes = buildFolderGroupNodes(
      [
        { id: 'tex_a', name: 'A', folder: 'Textures/Stone' },
        { id: 'tex_b', name: 'B', folder: 'Textures/Stone' },
        { id: 'tex_c', name: 'C', folder: 'Textures/Wood' },
        { id: 'tex_claimed', name: 'Claimed', folder: 'Textures/Stone' },
      ],
      new Set(['tex_claimed']),
      orderIndex,
      { idPrefix: 'tfolder:' },
    );
    expect(nodes.map((n) => n.id)).toEqual(['tfolder:Textures/Stone', 'tfolder:Textures/Wood']);
    expect(nodes[0].children.map((a) => a.id)).toEqual(['tex_b', 'tex_a']);
    expect(nodes[1].children.map((a) => a.id)).toEqual(['tex_c']);
  });

  it('flattens folder children but keeps categories', () => {
    const flat = flattenLibraryFolderNodes([
      { kind: 'category', id: 'tcat_x', name: 'Paint' },
      {
        kind: 'folder',
        id: 'tfolder:Stone',
        name: 'Stone',
        children: [{ id: 'tex_a' }, { id: 'tex_b' }],
      },
      { kind: 'texture', asset: { id: 'tex_loose' } },
    ], 'texture');
    expect(flat).toEqual([
      { kind: 'category', id: 'tcat_x', name: 'Paint' },
      { kind: 'texture', asset: { id: 'tex_a' } },
      { kind: 'texture', asset: { id: 'tex_b' } },
      { kind: 'texture', asset: { id: 'tex_loose' } },
    ]);
  });
});
