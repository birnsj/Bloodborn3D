import { describe, expect, it } from 'vitest';
import { filterFolderTree } from '../assets/contentFolderSearch.js';

const tree = [
  {
    path: 'Project Content',
    name: 'Project Content',
    children: [
      {
        path: 'Project Content/Meshes',
        name: 'Meshes',
        children: [
          { path: 'Project Content/Meshes/Props', name: 'Props', children: [] },
        ],
      },
      { path: 'Project Content/Materials', name: 'Materials', children: [] },
    ],
  },
];

describe('content folder search', () => {
  it('returns the full tree when the query is empty', () => {
    expect(filterFolderTree(tree, '')).toBe(tree);
  });

  it('keeps a matching folder and its children, and keeps parents of a match', () => {
    const meshes = filterFolderTree(tree, 'mesh');
    expect(meshes).toHaveLength(1);
    expect(meshes[0].children.map((n) => n.name)).toEqual(['Meshes']);
    expect(meshes[0].children[0].children.map((n) => n.name)).toEqual(['Props']);

    const props = filterFolderTree(tree, 'props');
    expect(props[0].name).toBe('Project Content');
    expect(props[0].children[0].name).toBe('Meshes');
    expect(props[0].children[0].children[0].name).toBe('Props');
  });

  it('drops folders that do not match', () => {
    expect(filterFolderTree(tree, 'no-such-folder')).toEqual([]);
  });
});
