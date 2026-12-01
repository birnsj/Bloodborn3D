import { describe, expect, it } from 'vitest';
import {
  PLAY_WINDOW_CUSTOM_ID,
  PLAY_WINDOW_FULL_ID,
  PLAY_WINDOW_MONITOR_ID,
  clampPlayWindowSize,
  fitPlayWindowInShell,
  normalizePlayWindowPresetId,
  playWindowToolbarLabel,
  readMonitorPlaySize,
  resolvePlayWindowTarget,
} from '../editor/play/playWindowPresets.js';
import { clampEditorSettings, DEFAULT_EDITOR_SETTINGS } from '../editor/editorSettingsPrefs.js';

describe('playWindowPresets', () => {
  it('defaults to full viewport', () => {
    expect(DEFAULT_EDITOR_SETTINGS.playWindowPresetId).toBe(PLAY_WINDOW_FULL_ID);
    expect(resolvePlayWindowTarget({}).full).toBe(true);
    expect(playWindowToolbarLabel({})).toBe('Full');
    expect(resolvePlayWindowTarget({ playWindowPresetId: 'full' }).label).toMatch(/In Editor/i);
  });

  it('resolves fixed presets, monitor size, and custom sizes', () => {
    const hd = resolvePlayWindowTarget({ playWindowPresetId: '16x9_720' });
    expect(hd.full).toBe(false);
    expect(hd.width).toBe(1280);
    expect(hd.height).toBe(720);

    const tall = resolvePlayWindowTarget({ playWindowPresetId: '16x10_1600' });
    expect(tall.width).toBe(2560);
    expect(tall.height).toBe(1600);

    // DPI-scaled CSS size (e.g. 1707×1019) must not be the reported monitor res —
    // multiply by devicePixelRatio to recover the native panel (e.g. 2560×1600).
    const monitor = resolvePlayWindowTarget(
      { playWindowPresetId: PLAY_WINDOW_MONITOR_ID },
      { width: 1706.67, height: 1066.67, availWidth: 1707, availHeight: 1019 },
      1.5,
    );
    expect(monitor.full).toBe(false);
    expect(monitor.width).toBe(2560);
    expect(monitor.height).toBe(1600);
    expect(playWindowToolbarLabel(
      { playWindowPresetId: PLAY_WINDOW_MONITOR_ID },
      { width: 1706.67, height: 1066.67 },
      1.5,
    )).toBe('2560×1600');
    expect(readMonitorPlaySize({ width: 1706.67, height: 1066.67 }, 1.5)).toEqual({
      width: 2560,
      height: 1600,
    });
    // Already-native CSS (DPR 1) stays as reported.
    expect(readMonitorPlaySize({ width: 2560, height: 1600 }, 1)).toEqual({
      width: 2560,
      height: 1600,
    });

    const custom = resolvePlayWindowTarget({
      playWindowPresetId: PLAY_WINDOW_CUSTOM_ID,
      playWindowCustomWidth: 900,
      playWindowCustomHeight: 500,
    });
    expect(custom.width).toBe(900);
    expect(custom.height).toBe(500);
    expect(normalizePlayWindowPresetId('nope')).toBe(PLAY_WINDOW_FULL_ID);
  });

  it('letterboxes into the shell without upscaling', () => {
    const fit = fitPlayWindowInShell(800, 600, { playWindowPresetId: '16x9_1080' });
    expect(fit.full).toBe(false);
    expect(fit.scaled).toBe(true);
    expect(fit.targetWidth).toBe(1920);
    expect(fit.targetHeight).toBe(1080);
    expect(fit.width).toBeLessThanOrEqual(800);
    expect(fit.height).toBeLessThanOrEqual(600);
    expect(Math.abs(fit.width / fit.height - 16 / 9)).toBeLessThan(0.02);

    const roomy = fitPlayWindowInShell(2400, 1400, { playWindowPresetId: '16x9_720' });
    expect(roomy.scaled).toBe(false);
    expect(roomy.width).toBe(1280);
    expect(roomy.height).toBe(720);
    expect(roomy.left).toBeGreaterThan(0);
  });

  it('clamps custom sizes through editor settings', () => {
    expect(clampPlayWindowSize(10, 10)).toEqual({ width: 320, height: 240 });
    const next = clampEditorSettings({
      playWindowPresetId: PLAY_WINDOW_CUSTOM_ID,
      playWindowCustomWidth: 99999,
      playWindowCustomHeight: 12,
    });
    expect(next.playWindowPresetId).toBe(PLAY_WINDOW_CUSTOM_ID);
    expect(next.playWindowCustomWidth).toBe(7680);
    expect(next.playWindowCustomHeight).toBe(240);
  });
});
