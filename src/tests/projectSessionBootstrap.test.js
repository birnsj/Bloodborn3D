import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_CONTROLLER_ASSET_ID } from '../assets/playControllerAssets.js';
import { LIGHTING_RIG_TAG } from '../editor/starterLightingRig.js';
import {
  bootstrapProjectEditorSession,
  restoreOrBootstrapProjectSession,
} from '../editor/projectSessionBootstrap.js';
import {
  RECENT_LEVELS_STORAGE_KEY,
  rememberRecentLevel,
} from '../editor/recentLevels.js';

describe('projectSessionBootstrap', () => {
  it('applies default controller + starter lighting without New Level spawn', () => {
    const applyLevelData = vi.fn();
    const selectAsset = vi.fn();
    bootstrapProjectEditorSession({
      applyLevelData,
      selectAsset,
      statusMessage: 'ok',
    });

    expect(selectAsset).toHaveBeenCalledWith(DEFAULT_CONTROLLER_ASSET_ID);
    expect(applyLevelData).toHaveBeenCalledTimes(1);
    const [data, opts] = applyLevelData.mock.calls[0];
    expect(opts.fileName).toBe('untitled.json');
    expect(opts.statusMessage).toBe('ok');
    expect(data.play?.controller).toBe('firstPerson');
    expect(data.play?.controllerAssetId).toBe(DEFAULT_CONTROLLER_ASSET_ID);
    expect(data.actors?.some((a) => a.name === 'Player Start')).toBe(false);
    expect(data.actors?.some((a) => (a.tags || []).includes(LIGHTING_RIG_TAG)
      || a.name === 'Lighting Rig')).toBe(true);
  });
});

describe('restoreOrBootstrapProjectSession', () => {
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

  it('loads the last game map when it still exists in this project', async () => {
    rememberRecentLevel('keep.json');
    const loadLevel = vi.fn(async () => ({}));
    const applyLevelData = vi.fn();
    const result = await restoreOrBootstrapProjectSession({
      available: ['keep.json', 'acceptance-rendering.json'],
      fallback: 'test-room.json',
      loadLevel,
      applyLevelData,
    });
    expect(result).toEqual({ kind: 'loaded', name: 'keep.json' });
    expect(loadLevel).toHaveBeenCalledWith('keep.json');
    expect(applyLevelData).not.toHaveBeenCalled();
  });

  it('falls back to test-room.json only when that map exists', async () => {
    const loadLevel = vi.fn(async () => ({}));
    const result = await restoreOrBootstrapProjectSession({
      available: ['test-room.json'],
      fallback: 'test-room.json',
      loadLevel,
      applyLevelData: vi.fn(),
    });
    expect(result).toEqual({ kind: 'loaded', name: 'test-room.json' });
    expect(loadLevel).toHaveBeenCalledWith('test-room.json');
  });

  it('boots the empty starter session when this project has no game map', async () => {
    rememberRecentLevel('test-room.json');
    const loadLevel = vi.fn(async () => ({}));
    const applyLevelData = vi.fn();
    const result = await restoreOrBootstrapProjectSession({
      available: ['acceptance-rendering.json', 'verify-2b.json'],
      fallback: 'test-room.json',
      loadLevel,
      applyLevelData,
      statusMessage: 'Ready',
    });
    expect(result).toEqual({ kind: 'bootstrap', name: 'untitled.json' });
    expect(loadLevel).not.toHaveBeenCalled();
    expect(applyLevelData).toHaveBeenCalledTimes(1);
    expect(applyLevelData.mock.calls[0][1].fileName).toBe('untitled.json');
  });

  it('boots the empty starter session when the last map fails to load', async () => {
    rememberRecentLevel('keep.json');
    const onLoadFailed = vi.fn();
    const applyLevelData = vi.fn();
    const result = await restoreOrBootstrapProjectSession({
      available: ['keep.json'],
      loadLevel: vi.fn(async () => { throw new Error('missing'); }),
      applyLevelData,
      onLoadFailed,
    });
    expect(onLoadFailed).toHaveBeenCalled();
    expect(result.kind).toBe('bootstrap');
    expect(applyLevelData.mock.calls[0][1].fileName).toBe('untitled.json');
  });
});
