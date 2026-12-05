/**
 * Sky Scene nest panel sizes: clamp + localStorage round-trip for the drag sashes.
 */
import { describe, expect, it } from 'vitest';
import {
  clampSkySceneLayout,
  DEFAULT_SKY_SCENE_LAYOUT,
  loadSkySceneLayout,
  saveSkySceneLayout,
  SKY_SCENE_LAYOUT_STORAGE_KEY,
} from '../editor/skybox/skySceneLayout.js';

function memoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => { map.set(k, String(v)); },
  };
}

describe('skySceneLayout', () => {
  it('clamps out-of-range sizes to safe bounds', () => {
    const next = clampSkySceneLayout({
      leftWidth: 40,
      rightWidth: 2000,
      assetsHeight: 10,
      outlinerFrac: 0.99,
    });
    expect(next.leftWidth).toBeGreaterThanOrEqual(160);
    expect(next.rightWidth).toBeLessThanOrEqual(480);
    expect(next.assetsHeight).toBeGreaterThanOrEqual(120);
    expect(next.outlinerFrac).toBeLessThanOrEqual(0.75);
  });

  it('falls back to defaults for empty or bad input', () => {
    expect(clampSkySceneLayout(null)).toEqual(DEFAULT_SKY_SCENE_LAYOUT);
    expect(clampSkySceneLayout({ leftWidth: 'nope' }).leftWidth).toBe(DEFAULT_SKY_SCENE_LAYOUT.leftWidth);
  });

  it('round-trips through localStorage', () => {
    const storage = memoryStorage();
    const saved = saveSkySceneLayout({ leftWidth: 300, rightWidth: 220, assetsHeight: 200, outlinerFrac: 0.5 }, storage);
    expect(storage.getItem(SKY_SCENE_LAYOUT_STORAGE_KEY)).toBeTruthy();
    expect(loadSkySceneLayout(storage)).toEqual(saved);
  });
});
