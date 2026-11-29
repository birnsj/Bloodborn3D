import { describe, expect, it } from 'vitest';
import {
  PROJECT_ART_ITEMS_DRAG_MIME,
  artDragItemIds,
  filterCollectionEligibleIds,
  hasProjectArtItemsDrag,
  readProjectArtItemIds,
  setProjectArtItemsDragData,
} from '../editor/projectArt/projectArtDrag.js';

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

describe('Project Art gallery drop vs collection drag', () => {
  it('panel ignores internal art-item drops on the gallery import handler', async () => {
    const { readFileSync } = await import('node:fs');
    const { dirname, join } = await import('node:path');
    const { fileURLToPath } = await import('node:url');
    const projectArtDir = join(dirname(fileURLToPath(import.meta.url)), '../editor/projectArt');
    // The panel is split across a few files; the gallery import handler lives in ProjectArtGallery.jsx.
    const panelSource = [
      'ProjectArtLibraryPanel.jsx',
      'ProjectArtGallery.jsx',
      'GenerationReferencesTray.jsx',
      'ArtPreviewDetail.jsx',
    ].map((name) => readFileSync(join(projectArtDir, name), 'utf8')).join('\n');
    expect(panelSource).toMatch(/hasProjectArtItemsDrag\(e\.dataTransfer\)\) return/);
    expect(panelSource).toContain('resolveCollectionEligibleFromItems');
  });
});
