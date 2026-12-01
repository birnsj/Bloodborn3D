import { describe, expect, it } from 'vitest';
import { layoutPlayWindowFrame } from '../player/playWindowLayout.js';
import {
  outerSizeForClientArea,
  playWindowClientMatches,
} from '../player/playWindowSize.js';

describe('playWindowLayout', () => {
  it('does not upscale a fixed preset when the shell is larger', () => {
    const frame = layoutPlayWindowFrame(1920, 1080, 1280, 720, { fillWindow: false });
    expect(frame.fillWindow).toBe(false);
    expect(frame.width).toBe(1280);
    expect(frame.height).toBe(720);
    expect(frame.bufferWidth).toBe(1280);
    expect(frame.bufferHeight).toBe(720);
    expect(frame.scaled).toBe(false);
    expect(frame.left).toBeGreaterThan(0);
    expect(frame.top).toBeGreaterThan(0);
  });

  it('fills the popup when the client area already matches the preset', () => {
    const frame = layoutPlayWindowFrame(1920, 1080, 1920, 1080, { fillWindow: false });
    expect(frame.scaled).toBe(false);
    expect(frame.width).toBe(1920);
    expect(frame.height).toBe(1080);
    expect(frame.bufferWidth).toBe(1920);
    expect(frame.bufferHeight).toBe(1080);
    expect(frame.left).toBe(0);
    expect(frame.top).toBe(0);
  });

  it('scales down only when the shell is smaller than the preset', () => {
    const frame = layoutPlayWindowFrame(800, 600, 1920, 1080, { fillWindow: false });
    expect(frame.scaled).toBe(true);
    expect(frame.width).toBeLessThanOrEqual(800);
    expect(frame.height).toBeLessThanOrEqual(600);
    expect(Math.abs(frame.width / frame.height - 16 / 9)).toBeLessThan(0.02);
  });

  it('fills the shell only when fillWindow is set', () => {
    const frame = layoutPlayWindowFrame(1600, 900, 1280, 720, { fillWindow: true });
    expect(frame.fillWindow).toBe(true);
    expect(frame.width).toBe(1600);
    expect(frame.height).toBe(900);
    expect(frame.bufferWidth).toBe(1600);
    expect(frame.bufferHeight).toBe(900);
  });
});

describe('playWindowSize', () => {
  it('pads outer size so the client area can match the preset', () => {
    const win = { innerWidth: 1280, innerHeight: 720, outerWidth: 1296, outerHeight: 790 };
    const outer = outerSizeForClientArea(win, 1920, 1080);
    expect(outer.width).toBe(1920 + 16);
    expect(outer.height).toBe(1080 + 70);
    expect(playWindowClientMatches(1920, 1080, 1920, 1080)).toBe(true);
    expect(playWindowClientMatches(2560, 1440, 1920, 1080)).toBe(false);
  });
});
