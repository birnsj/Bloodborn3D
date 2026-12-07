import { describe, expect, it } from 'vitest';
import {
  PROJECT_ART_ITEMS_DRAG_MIME,
  artDragItemIds,
  artItemFolder,
  filterCollectionEligibleIds,
  planArtFolderMove,
  hasProjectArtItemsDrag,
  readProjectArtItemIds,
  setProjectArtItemsDragData,
} from '../editor/projectArt/projectArtDrag.js';
import { projectArtPanelFiles } from './helpers/projectArtPanelSource.js';

function fakeDataTransfer(seed = {}) {
  const store = { ...seed };
  return {
    types: Object.keys(store),
    effectAllowed: 'none',
    setData(type, value) {
      store[type] = String(value);
      this.types = Object.keys(store);
    },
    getData(type) {
      return store[type] || '';
    },
  };
}

describe('projectArtDrag', () => {
  it('drags multi-selection when the dragged tile is selected', () => {
    expect(artDragItemIds(['a', 'b', 'c'], 'b')).toEqual(['a', 'b', 'c']);
    expect(artDragItemIds(['a', 'b'], 'z')).toEqual(['z']);
    expect(artDragItemIds([], 'a')).toEqual(['a']);
  });

  it('round-trips item ids through the drag mime', () => {
    const dt = fakeDataTransfer();
    setProjectArtItemsDragData(dt, ['art_1', 'art_2', 'art_1']);
    expect(hasProjectArtItemsDrag(dt)).toBe(true);
    expect(dt.getData(PROJECT_ART_ITEMS_DRAG_MIME)).toContain('art_1');
    expect(readProjectArtItemIds(dt)).toEqual(['art_1', 'art_2']);
  });

  it('filters Drive / read-only items out of collection drops', () => {
    const items = [
      { id: 'local', title: 'Local' },
      { id: 'drive', title: 'Drive', source: 'gdrive' },
      { id: 'ro', title: 'RO', readOnly: true },
    ];
    expect(filterCollectionEligibleIds(['local', 'drive', 'ro', 'missing'], items)).toEqual(['local']);
  });
});

describe('Project Art drag to folder (move)', () => {
  const items = [
    { id: 'a', title: 'A', relativePath: 'Imports/a.png' },
    { id: 'b', title: 'B', relativePath: 'Props/b.png' },
    { id: 'root', title: 'Root', relativePath: 'root.png' },
    { id: 'drive', title: 'D', relativePath: 'd.png', source: 'gdrive' },
  ];

  it('allows both copy (collections) and move (folders) on one drag', () => {
    const dt = fakeDataTransfer();
    setProjectArtItemsDragData(dt, ['a']);
    expect(dt.effectAllowed).toBe('copyMove');
  });

  it('finds the folder an item lives in', () => {
    expect(artItemFolder(items[0])).toBe('Imports');
    expect(artItemFolder(items[2])).toBe('');
    expect(artItemFolder({ relativePath: 'A\\B\\c.png' })).toBe('A/B');
  });

  it('plans which dropped images actually move', () => {
    const plan = planArtFolderMove(['a', 'b', 'root', 'drive', 'missing'], 'Props', items);
    expect(plan.toMove.map((i) => i.id)).toEqual(['a', 'root']);
    expect(plan.alreadyThere).toBe(1);
    expect(plan.readOnly).toBe(1);
  });

  it('treats the empty path as the Project Art root', () => {
    const plan = planArtFolderMove(['a', 'root'], '', items);
    expect(plan.toMove.map((i) => i.id)).toEqual(['a']);
    expect(plan.alreadyThere).toBe(1);
  });

  it('wires the folder tree rows as drop targets that move through projectArtMove', async () => {
    const { readFileSync } = await import('node:fs');
    const { dirname, join } = await import('node:path');
    const { fileURLToPath } = await import('node:url');
    const dir = join(dirname(fileURLToPath(import.meta.url)), '../editor/projectArt');
    const tree = readFileSync(join(dir, 'ProjectArtFolderTree.jsx'), 'utf8');
    const panel = readFileSync(join(dir, 'ProjectArtLibraryPanel.jsx'), 'utf8');
    expect(tree).toContain('IconFolder');
    expect(tree).toContain('bb-project-art__folder-icon');
    expect(tree).toContain('bb-content-folder__count');
    expect(tree).toContain('rootCount');
    expect(tree).toContain('onItemsDrop');
    const hook = readFileSync(join(dir, 'useProjectArtFolderDrop.js'), 'utf8');
    expect(panel).toContain('useProjectArtFolderDrop');
    expect(hook).toContain('planArtFolderMove');
    expect(hook).toMatch(/projectArtMove\(\{ from: item\.relativePath, toDir: folderPath \}\)/);
  });
});

describe('Project Art gallery drop vs collection drag', () => {
  it('panel ignores internal art-item drops on the gallery import handler', async () => {
    const { readFileSync } = await import('node:fs');
    const { dirname, join } = await import('node:path');
    const { fileURLToPath } = await import('node:url');
    const projectArtDir = join(dirname(fileURLToPath(import.meta.url)), '../editor/projectArt');
    // The panel is split across a few files; the gallery import handler lives in ProjectArtGallery.jsx.
    const panelSource = [
      ...projectArtPanelFiles(),
      'ProjectArtGallery.jsx',
      'GenerationReferencesTray.jsx',
      'ArtPreviewDetail.jsx',
    ].map((name) => readFileSync(join(projectArtDir, name), 'utf8')).join('\n');
    expect(panelSource).toMatch(/hasProjectArtItemsDrag\(e\.dataTransfer\)\) return/);
    expect(panelSource).toContain('resolveCollectionEligibleFromItems');
  });
});
