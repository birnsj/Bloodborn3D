import { describe, expect, it } from 'vitest';
import {
  DEFAULT_GAME_SETTINGS,
  GAME_SETTINGS_REL,
  mergeGameSettings,
  normalizeGameSettings,
  normalizeStartingMapRef,
  startingMapDisplayName,
  startingMapToPlayerLevelName,
} from '../core/gameSettings.js';
import { PlayerBootError, resolvePlayerBootLevel } from '../player/resolvePlayerBootLevel.js';
import {
  gamePlayerUrl,
  LaunchGameError,
  resolveLaunchStartingMap,
} from '../editor/play/launchGameWindow.js';

describe('gameSettings', () => {
  it('normalizes Starting Map refs like the Levels list', () => {
    expect(normalizeStartingMapRef('test-room')).toBe('test-room.json');
    expect(normalizeStartingMapRef('test-room.json')).toBe('test-room.json');
    expect(normalizeStartingMapRef('tutorials/empty')).toBe('tutorials/empty.json');
    expect(normalizeStartingMapRef('')).toBeNull();
    expect(normalizeStartingMapRef('../secret')).toBeNull();
    expect(startingMapDisplayName('test-room.json')).toBe('test-room');
    expect(startingMapToPlayerLevelName('blank-hall.json')).toBe('blank-hall');
  });

  it('clamps raw settings and merge patches', () => {
    expect(normalizeGameSettings(null)).toEqual(DEFAULT_GAME_SETTINGS);
    expect(normalizeGameSettings({ startingMap: 'blank-hall' }).startingMap).toBe('blank-hall.json');
    expect(mergeGameSettings(
      { startingMap: 'test-room.json' },
      { startingMap: '' },
    ).startingMap).toBeNull();
    expect(GAME_SETTINGS_REL).toBe('game-settings.json');
  });
});

describe('resolvePlayerBootLevel', () => {
  it('prefers ?level= over settings', async () => {
    const boot = await resolvePlayerBootLevel({
      search: '?level=blank-hall',
      fetchJson: async () => ({ startingMap: 'test-room.json' }),
    });
    expect(boot).toEqual({ levelName: 'blank-hall', source: 'query' });
  });

  it('uses Starting Map when the query is absent', async () => {
    const boot = await resolvePlayerBootLevel({
      search: '',
      fetchJson: async () => ({ startingMap: 'test-room.json' }),
    });
    expect(boot).toEqual({ levelName: 'test-room', source: 'settings' });
  });

  it('errors when Starting Map is unset and no query', async () => {
    await expect(resolvePlayerBootLevel({
      search: '?',
      fetchJson: async () => ({ startingMap: null }),
    })).rejects.toMatchObject({
      code: 'STARTING_MAP_UNSET',
      name: 'PlayerBootError',
    });
    await expect(resolvePlayerBootLevel({
      search: '',
      fetchJson: async () => {
        throw new Error('Failed to load /assets/game-settings.json: 404');
      },
    })).rejects.toBeInstanceOf(PlayerBootError);
    await expect(resolvePlayerBootLevel({
      search: '',
      fetchJson: async () => {
        throw new Error('Unexpected token \'<\', "<!doctype "... is not valid JSON');
      },
    })).rejects.toMatchObject({ code: 'STARTING_MAP_UNSET' });
  });
});

describe('resolveLaunchStartingMap', () => {
  it('rejects unset and missing maps without substituting another', async () => {
    await expect(resolveLaunchStartingMap({
      settings: { startingMap: null },
      levels: ['test-room.json', 'blank-hall.json'],
    })).rejects.toMatchObject({ code: 'STARTING_MAP_UNSET' });

    await expect(resolveLaunchStartingMap({
      settings: { startingMap: 'missing-map.json' },
      levels: ['test-room.json'],
    })).rejects.toBeInstanceOf(LaunchGameError);

    await expect(resolveLaunchStartingMap({
      settings: { startingMap: 'blank-hall' },
      levels: ['test-room.json', 'blank-hall.json'],
    })).resolves.toMatchObject({
      startingMap: 'blank-hall.json',
      levelName: 'blank-hall',
    });
  });

  it('builds the canonical player URL without a level query', () => {
    expect(gamePlayerUrl('http://localhost:5173')).toBe('http://localhost:5173/player.html');
  });
});
