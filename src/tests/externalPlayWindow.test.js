// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  PLAY_WINDOW_STORAGE_PREFIX,
  clearExternalPlaySession,
  closeExternalPlayWindow,
  isExternalPlayActive,
  openExternalPlayWindow,
} from '../editor/play/externalPlayWindow.js';
import { takePlayWindowPayload } from '../player/playWindowPayload.js';
import { World } from '../core/World.js';

describe('externalPlayWindow', () => {
  beforeEach(() => {
    clearExternalPlaySession();
    sessionStorage.clear();
    vi.restoreAllMocks();
  });

  it('returns null for In Editor · Full (no popup)', () => {
    const world = new World({ name: 'Empty' });
    const opened = openExternalPlayWindow({
      world,
      settings: { playWindowPresetId: 'full' },
    });
    expect(opened).toBeNull();
    expect(isExternalPlayActive()).toBe(false);
  });

  it('writes a payload and opens a sized popup for fixed presets', () => {
    const world = new World({ name: 'Demo' });
    const fakeWin = { closed: false, focus: vi.fn(), close: vi.fn() };
    const openSpy = vi.spyOn(window, 'open').mockReturnValue(fakeWin);

    const opened = openExternalPlayWindow({
      world,
      settings: { playWindowPresetId: '16x9_720' },
      levelName: 'demo.json',
    });

    expect(opened.width).toBe(1280);
    expect(opened.height).toBe(720);
    expect(openSpy).toHaveBeenCalled();
    // Outer features include title-bar chrome so the *client* area can be 1280×720.
    const features = String(openSpy.mock.calls[0][2] || '');
    expect(features).toMatch(/resizable=no/);
    expect(features).toMatch(/width=1296/);
    expect(features).toMatch(/height=790/);
    const windowName = String(openSpy.mock.calls[0][1] || '');
    expect(windowName).toMatch(/^bloodbound-play-/);
    const url = openSpy.mock.calls[0][0];
    expect(url).toMatch(/\/play-window\.html\?id=/);
    const id = new URL(url, 'http://localhost').searchParams.get('id');
    const key = `${PLAY_WINDOW_STORAGE_PREFIX}${id}`;
    expect(sessionStorage.getItem(key)).toBeTruthy();

    const payload = takePlayWindowPayload(id);
    expect(payload.levelName).toBe('demo');
    expect(payload.levelData).toBeTruthy();
    expect(sessionStorage.getItem(key)).toBeNull();

    expect(isExternalPlayActive()).toBe(true);
    closeExternalPlayWindow();
    expect(fakeWin.close).toHaveBeenCalled();
    expect(isExternalPlayActive()).toBe(false);
  });

  it('throws when the pop-up is blocked', () => {
    const world = new World({ name: 'Blocked' });
    vi.spyOn(window, 'open').mockReturnValue(null);
    expect(() => openExternalPlayWindow({
      world,
      settings: { playWindowPresetId: '16x9_480' },
    })).toThrow(/Pop-up blocked/i);
  });
});
