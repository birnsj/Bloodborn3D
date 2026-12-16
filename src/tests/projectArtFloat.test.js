import { describe, expect, it, beforeEach } from 'vitest';
import {
  PROJECT_ART_FLOAT_STORAGE_KEY,
  __testResetProjectArtFloat,
  clampFloatHeight,
  clampFloatWidth,
  closeProjectArtFloat,
  getProjectArtFloatState,
  openProjectArtFloat,
  updateProjectArtFloatGeometry,
} from '../editor/projectArt/projectArtFloatStore.js';

describe('project art float preview', () => {
  const mem = new Map();
  beforeEach(() => {
    mem.clear();
    globalThis.localStorage = {
      getItem: (k) => (mem.has(k) ? mem.get(k) : null),
      setItem: (k, v) => { mem.set(k, String(v)); },
      removeItem: (k) => { mem.delete(k); },
    };
    __testResetProjectArtFloat();
  });

  it('opens with an item and closes without clearing geometry', () => {
    openProjectArtFloat({
      id: 'art_1',
      title: 'Hero',
      relativePath: 'Characters/hero.png',
    });
    expect(getProjectArtFloatState().visible).toBe(true);
    expect(getProjectArtFloatState().item.title).toBe('Hero');
    closeProjectArtFloat();
    expect(getProjectArtFloatState().visible).toBe(false);
    expect(getProjectArtFloatState().item).toBeTruthy();
  });

  it('opens a staged URL reference and can arm Select Region', () => {
    openProjectArtFloat({
      id: 'openart-ref:wall.png',
      title: 'wall.png',
      imageUrl: '/api/openart?action=staging-file&stagingId=ref_1',
    }, { armRegion: true });
    const state = getProjectArtFloatState();
    expect(state.visible).toBe(true);
    expect(state.item.imageUrl).toContain('stagingId=ref_1');
    expect(state.armRegion).toBe(true);
  });

  it('clamps and persists resize geometry', () => {
    updateProjectArtFloatGeometry({ w: 40, h: 9000, x: 12, y: 40 });
    const state = getProjectArtFloatState();
    expect(state.w).toBe(clampFloatWidth(40));
    expect(state.h).toBe(clampFloatHeight(9000));
    expect(state.x).toBe(12);
    expect(state.y).toBe(40);
    expect(mem.get(PROJECT_ART_FLOAT_STORAGE_KEY)).toBeTruthy();
  });
});
