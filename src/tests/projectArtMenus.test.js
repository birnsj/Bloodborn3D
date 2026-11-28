import { describe, expect, it, vi } from 'vitest';
import {
  buildGalleryBackgroundMenuItems,
  buildImageMenuItems,
} from '../editor/projectArt/projectArtMenus.js';
import { formatArtItemAriaLabel } from '../editor/projectArt/artItemHoverTitle.js';

describe('projectArtMenus', () => {
  it('leads local image menus with Open Preview and collection submenu', () => {
    const run = vi.fn();
    const items = buildImageMenuItems({
      item: { id: 'art_1', title: 'Alpha', favorite: false },
      multiCount: 1,
      collections: [{ id: 'col_1', name: 'Mood' }],
      run,
    });
    expect(items[0].id).toBe('open-preview');
    expect(items.some((i) => i.id === 'add-refs')).toBe(true);
    expect(items.some((i) => i.id === 'send-generation')).toBe(true);
    const collections = items.find((i) => i.id === 'collections');
    expect(collections?.submenu?.some((s) => s.id === 'add-col-col_1')).toBe(true);
    expect(collections?.submenu?.some((s) => s.id === 'new-collection')).toBe(true);
  });

  it('keeps Drive items on copy/open actions without organize edits', () => {
    const items = buildImageMenuItems({
      item: {
        id: 'drive_1',
        title: 'Drive',
        source: 'gdrive',
        provenance: { webViewLink: 'https://drive.google.com/file/d/x' },
      },
      multiCount: 1,
      collections: [{ id: 'col_1', name: 'Mood' }],
      run: () => {},
    });
    expect(items.some((i) => i.id === 'copy-to-project-art')).toBe(true);
    expect(items.some((i) => i.id === 'open-drive')).toBe(true);
    expect(items.some((i) => i.id === 'collections')).toBe(false);
    expect(items.some((i) => i.id === 'delete')).toBe(false);
  });

  it('disables Import on empty-gallery menu when no folder is open', () => {
    const items = buildGalleryBackgroundMenuItems({
      hasFolder: false,
      run: () => {},
    });
    expect(items.find((i) => i.id === 'import')?.disabled).toBe(true);
  });
});

describe('formatArtItemAriaLabel', () => {
  it('flattens hover lines for accessibility', () => {
    expect(formatArtItemAriaLabel({
      title: 'Alpha',
      relativePath: 'Environments/a.png',
      tags: ['gothic'],
    })).toBe('Alpha, Environments/a.png, Tags: gothic');
  });
});
