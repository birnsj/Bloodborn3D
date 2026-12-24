import { describe, expect, it } from 'vitest';
import {
  DEFAULT_GAME_VIEW_HIDE,
  GAME_VIEW_HIDE_ITEMS,
  clampGameViewHide,
  gameViewAllowsHelper,
} from '../runtime/viewport/gameViewHide.js';
import { clampEditorSettings, DEFAULT_EDITOR_SETTINGS } from '../editor/editorSettingsPrefs.js';

describe('Game View hide flags', () => {
  it('hides every listed helper by default', () => {
    expect(GAME_VIEW_HIDE_ITEMS.length).toBeGreaterThan(10);
    expect(Object.values(DEFAULT_GAME_VIEW_HIDE).every(Boolean)).toBe(true);
    expect(clampEditorSettings({}).gameViewHide.lights).toBe(true);
    expect(DEFAULT_EDITOR_SETTINGS.gameViewHide.lights).toBe(true);
    expect(GAME_VIEW_HIDE_ITEMS.some((item) => item.key === 'grid')).toBe(false);
  });

  it('keeps a helper visible in Game View only when that hide flag is off', () => {
    expect(gameViewAllowsHelper({
      editMode: true,
      gameView: true,
      hide: DEFAULT_GAME_VIEW_HIDE,
      kind: 'lights',
    })).toBe(false);
    expect(gameViewAllowsHelper({
      editMode: true,
      gameView: true,
      hide: { ...DEFAULT_GAME_VIEW_HIDE, lights: false },
      kind: 'lights',
    })).toBe(true);
    expect(gameViewAllowsHelper({
      editMode: false,
      gameView: false,
      hide: { lights: false },
      kind: 'lights',
    })).toBe(false);
  });

  it('fills missing hide keys from the defaults', () => {
    expect(clampGameViewHide({ lights: false }).lights).toBe(false);
    expect(clampGameViewHide({ lights: false }).collision).toBe(true);
    expect(clampGameViewHide(null).collision).toBe(true);
    expect(clampGameViewHide({ grid: false }).grid).toBeUndefined();
  });
});
