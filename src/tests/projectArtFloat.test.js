import { describe, expect, it, beforeEach } from 'vitest';
import {
  PROJECT_ART_FLOAT_STORAGE_KEY,
  __testResetProjectArtFloat,
  clampFloatHeight,
  clampFloatWidth,
  closeProjectArtFloat,
  clampProjectArtFloatPosition,
  fitProjectArtFloatSize,
  placeProjectArtFloatAtDrop,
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

  it('opens the window at half the image size plus chrome and scales large pictures down', () => {
    expect(fitProjectArtFloatSize({
      naturalW: 512,
      naturalH: 512,
      chromeH: 96,
      viewportW: 1400,
      viewportH: 900,
    })).toEqual({ w: 256, h: 352 });

    const fitted = fitProjectArtFloatSize({
      naturalW: 2048,
      naturalH: 1024,
      chromeH: 96,
      viewportW: 800,
      viewportH: 600,
    });
    expect(fitted.w).toBeLessThanOrEqual(784);
    expect(fitted.h).toBeLessThanOrEqual(584);
    expect(fitted.w / (fitted.h - 96)).toBeCloseTo(2, 1);
  });

  it('lets a preview hang off the bottom while keeping the title bar reachable', () => {
    expect(clampProjectArtFloatPosition({
      x: 469,
      y: 429,
      w: 1024,
      h: 1103,
      viewportW: 1376,
      viewportH: 1266,
    })).toEqual({ x: 469, y: 429 });
    expect(clampProjectArtFloatPosition({
      x: 200,
      y: 1240,
      w: 640,
      h: 720,
      viewportW: 1376,
      viewportH: 1266,
    })).toEqual({ x: 200, y: 1230 });
  });

  it('places a dropped preview under the cursor', () => {
    expect(placeProjectArtFloatAtDrop({
      clientX: 520,
      clientY: 340,
      w: 400,
      h: 360,
      viewportW: 1376,
      viewportH: 1266,
    })).toEqual({ x: 496, y: 324 });
  });

  it('opens a dropped preview at the drop point and moves the same image there', () => {
    openProjectArtFloat({
      id: 'art_drop',
      title: 'Drop',
      relativePath: 'drop.png',
    }, { clientX: 420, clientY: 280 });
    const opened = getProjectArtFloatState();
    expect(opened.x).toBe(396);
    expect(opened.y).toBe(264);

    openProjectArtFloat({
      id: 'art_drop',
      title: 'Drop again',
      relativePath: 'drop.png',
    }, { clientX: 610, clientY: 510 });
    const moved = getProjectArtFloatState();
    expect(moved.windows).toHaveLength(1);
    expect(moved.x).toBe(586);
    expect(moved.y).toBe(494);
  });

  it('keeps a second image open and raises the same image instead of duplicating it', () => {
    openProjectArtFloat({
      id: 'art_a',
      title: 'A',
      relativePath: 'a.png',
    });
    openProjectArtFloat({
      id: 'art_b',
      title: 'B',
      relativePath: 'b.png',
    });
    const opened = getProjectArtFloatState();
    expect(opened.windows).toHaveLength(2);
    expect(opened.windows.map((win) => win.item.id)).toEqual(['art_a', 'art_b']);
    expect(opened.item.id).toBe('art_b');
    expect(opened.windows[1].x).not.toBe(opened.windows[0].x);

    const firstId = opened.windows[0].id;
    openProjectArtFloat({
      id: 'art_a',
      title: 'A again',
      relativePath: 'a.png',
    });
    const raised = getProjectArtFloatState();
    expect(raised.windows).toHaveLength(2);
    expect(raised.windowId).toBe(firstId);
    expect(raised.item.title).toBe('A again');
    expect(raised.restoreNonce).toBeGreaterThan(0);

    closeProjectArtFloat(firstId);
    const remaining = getProjectArtFloatState();
    expect(remaining.visible).toBe(true);
    expect(remaining.windows).toHaveLength(1);
    expect(remaining.item.id).toBe('art_b');
  });
});
