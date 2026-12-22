import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  RECENT_LEVELS_STORAGE_KEY,
  filterRecentLevels,
  getRecentLevelsSnapshot,
  loadRecentLevels,
  normalizeRecentLevels,
  rememberRecentLevel,
  resolveLastLoadedLevel,
  saveRecentLevels,
} from '../editor/recentLevels.js';

describe('recentLevels', () => {
  const mem = new Map();

  beforeEach(() => {
    mem.clear();
    globalThis.localStorage = {
      getItem: (k) => (mem.has(k) ? mem.get(k) : null),
      setItem: (k, v) => { mem.set(k, String(v)); },
      removeItem: (k) => { mem.delete(k); },
      clear: () => mem.clear(),
    };
  });

  afterEach(() => {
    mem.clear();
    try {
      localStorage.removeItem(RECENT_LEVELS_STORAGE_KEY);
    } catch {
      /* ignore */
    }
  });

  it('normalizes and dedupes newest first', () => {
    expect(normalizeRecentLevels([
      'a.json',
      'A.json',
      { name: 'b.json' },
      '',
      'c.json',
    ])).toEqual(['a.json', 'b.json', 'c.json']);
  });

  it('remembers and filters to levels present in the project', () => {
    rememberRecentLevel('gone.json');
    rememberRecentLevel('keep.json');
    rememberRecentLevel('also.json');
    expect(loadRecentLevels()[0]).toBe('also.json');
    expect(filterRecentLevels(['keep.json', 'also.json', 'other.json'])).toEqual([
      'also.json',
      'keep.json',
    ]);
  });

  it('caps the stored list', () => {
    const many = Array.from({ length: 20 }, (_, i) => `level-${i}.json`);
    saveRecentLevels(many);
    expect(loadRecentLevels()).toHaveLength(10);
  });

  it('resolves the last loaded level still present in the project', () => {
    rememberRecentLevel('old.json');
    rememberRecentLevel('gone.json');
    rememberRecentLevel('latest.json');
    expect(resolveLastLoadedLevel(['old.json', 'latest.json', 'other.json'])).toBe('latest.json');
    expect(resolveLastLoadedLevel(['other.json'], { fallback: 'test-room.json' })).toBe('other.json');
    expect(resolveLastLoadedLevel(
      ['other.json', 'test-room.json'],
      { fallback: 'test-room.json', recent: [] },
    )).toBe('test-room.json');
    expect(resolveLastLoadedLevel([], { fallback: 'test-room.json' })).toBe(null);
  });

  it('keeps Open Recent and startup restore on this game’s maps', () => {
    rememberRecentLevel('test-room.json');
    rememberRecentLevel('acceptance-rendering.json');
    rememberRecentLevel('tutorials/empty.json');
    rememberRecentLevel('verify-2b.json');
    rememberRecentLevel('ragdoll-test-room.json');
    expect(loadRecentLevels()).toEqual(['ragdoll-test-room.json', 'test-room.json']);
    expect(filterRecentLevels([
      'acceptance-rendering.json',
      'ragdoll-test-room.json',
      'test-room.json',
      'verify-2b.json',
    ])).toEqual(['ragdoll-test-room.json', 'test-room.json']);
    expect(resolveLastLoadedLevel(
      ['acceptance-convex-brushes.json', 'test-room.json', 'ragdoll-test-room.json'],
      { recent: ['acceptance-rendering.json', 'ragdoll-test-room.json'], fallback: 'test-room.json' },
    )).toBe('ragdoll-test-room.json');
    expect(resolveLastLoadedLevel(
      ['acceptance-convex-brushes.json', 'acceptance-gothic-mansion.json', 'test-room.json'],
      { recent: ['acceptance-rendering.json'], fallback: 'test-room.json' },
    )).toBe('test-room.json');
    rememberRecentLevel('acceptance-gothic-mansion.json');
    expect(loadRecentLevels()[0]).toBe('acceptance-gothic-mansion.json');
  });

  it('keeps a stable snapshot identity for useSyncExternalStore', () => {
    rememberRecentLevel('stable.json');
    const a = getRecentLevelsSnapshot();
    const b = getRecentLevelsSnapshot();
    expect(a).toBe(b);
    rememberRecentLevel('next.json');
    const c = getRecentLevelsSnapshot();
    expect(c).not.toBe(a);
    expect(c[0]).toBe('next.json');
    expect(getRecentLevelsSnapshot()).toBe(c);
  });
});
