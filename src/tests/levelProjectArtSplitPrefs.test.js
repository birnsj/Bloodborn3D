import { beforeEach, describe, expect, it } from 'vitest';
import {
  clampLevelProjectArtHeight,
  LEVEL_PROJECT_ART_H_DEFAULT,
  LEVEL_PROJECT_ART_H_MAX,
  LEVEL_PROJECT_ART_H_MIN,
  LEVEL_PROJECT_ART_SPLIT_KEY,
  loadLevelProjectArtHeight,
  saveLevelProjectArtHeight,
} from '../editor/layout/levelProjectArtSplitPrefs.js';

function installMemoryStorage() {
  const map = new Map();
  globalThis.localStorage = {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => { map.set(k, String(v)); },
    removeItem: (k) => { map.delete(k); },
    clear: () => map.clear(),
  };
}

describe('level Project Art split height', () => {
  beforeEach(() => {
    installMemoryStorage();
  });

  it('clamps missing and out-of-range heights', () => {
    expect(clampLevelProjectArtHeight(undefined)).toBe(LEVEL_PROJECT_ART_H_DEFAULT);
    expect(clampLevelProjectArtHeight(20)).toBe(LEVEL_PROJECT_ART_H_MIN);
    expect(clampLevelProjectArtHeight(9000)).toBe(LEVEL_PROJECT_ART_H_MAX);
    expect(clampLevelProjectArtHeight(300.4)).toBe(300);
  });

  it('loads the default then persists a resized height', () => {
    expect(loadLevelProjectArtHeight()).toBe(LEVEL_PROJECT_ART_H_DEFAULT);
    expect(saveLevelProjectArtHeight(220)).toBe(220);
    expect(localStorage.getItem(LEVEL_PROJECT_ART_SPLIT_KEY)).toBe('220');
    expect(loadLevelProjectArtHeight()).toBe(220);
  });
});
