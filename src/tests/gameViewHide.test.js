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
    expect(clampEditorSettings({}).gameViewHide.grid).toBe(true);
    expect(DEFAULT_EDITOR_SETTINGS.gameViewHide.lights).toBe(true);
  });

  it('keeps a helper visible in Game View only when that hide flag is off', () => {
    expect(gameViewAllowsHelper({
      editMode: true,
      gameView: true,
      hide: DEFAULT_GAME_VIEW_HIDE,
      kind: 'grid',
    })).toBe(false);
    expect(gameViewAllowsHelper({
      editMode: true,
      gameView: true,
      hide: { ...DEFAULT_GAME_VIEW_HIDE, grid: false },
      kind: 'grid',
    })).toBe(true);
    expect(gameViewAllowsHelper({
      editMode: false,
      gameView: false,
      hide: { grid: false },
      kind: 'grid',
    })).toBe(false);
  });

  it('fills missing hide keys from the defaults', () => {
    expect(clampGameViewHide({ grid: false }).grid).toBe(false);
    expect(clampGameViewHide({ grid: false }).lights).toBe(true);
    expect(clampGameViewHide(null).collision).toBe(true);
  });
});
