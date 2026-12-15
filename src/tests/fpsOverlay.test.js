// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { createFpsOverlay, shortGpuLabel } from '../runtime/fpsOverlay.js';

afterEach(() => {
  document.body.innerHTML = '';
});

describe('fpsOverlay', () => {
  it('defaults to hidden', () => {
    const overlay = createFpsOverlay({ parent: document.body });
    expect(overlay.isVisible()).toBe(false);
    expect(overlay.el.style.display).toBe('none');
    overlay.tick(0);
    overlay.tick(600);
    expect(overlay.el.textContent).toBe('— FPS');
    overlay.dispose();
  });

  it('mounts a readable counter on the canvas parent', () => {
    const wrap = document.createElement('div');
    const canvas = document.createElement('canvas');
    wrap.appendChild(canvas);
    document.body.appendChild(wrap);
    const overlay = createFpsOverlay({ canvas, visible: true });
    expect(overlay.el.dataset.testid).toBe('fps-overlay');
    expect(overlay.el.style.left).toBe('48px');
    expect(wrap.contains(overlay.el)).toBe(true);
    overlay.tick(0);
    overlay.tick(600);
    expect(overlay.el.textContent).toMatch(/\d+ FPS/);
    expect(overlay.el.textContent).toMatch(/ms/);
    overlay.dispose();
    expect(wrap.contains(overlay.el)).toBe(false);
  });

  it('shortGpuLabel pulls the chip name out of ANGLE strings', () => {
    expect(shortGpuLabel('ANGLE (NVIDIA, NVIDIA GeForce RTX 5070 Ti Laptop GPU (0x00002F58) Direct3D11 vs_5_0 ps_5_0, D3D11)'))
      .toContain('RTX 5070 Ti');
    expect(shortGpuLabel('ANGLE (AMD, AMD Radeon(TM) 880M Graphics, OpenGL 4.6)'))
      .toContain('Radeon');
  });

  it('includes the GPU label when getGpuInfo is provided', () => {
    const overlay = createFpsOverlay({
      parent: document.body,
      visible: true,
      getGpuInfo: () => 'ANGLE (NVIDIA, NVIDIA GeForce RTX 5070 Ti Laptop GPU, D3D11)',
    });
    overlay.tick(0);
    overlay.tick(600);
    expect(overlay.el.textContent).toMatch(/RTX 5070 Ti/);
    overlay.dispose();
  });

  it('setVisible hides the element without disposing it', () => {
    const overlay = createFpsOverlay({ parent: document.body, visible: true });
    overlay.setVisible(false);
    expect(overlay.el.style.display).toBe('none');
    expect(overlay.isVisible()).toBe(false);
    overlay.setVisible(true);
    expect(overlay.el.style.display).toBe('');
    expect(overlay.isVisible()).toBe(true);
    overlay.dispose();
  });

  it('returns a no-op overlay when document.createElement is missing', () => {
    const prev = document.createElement;
    document.createElement = undefined;
    try {
      const overlay = createFpsOverlay();
      expect(overlay.el).toBeNull();
      expect(() => overlay.tick(0)).not.toThrow();
      expect(() => overlay.dispose()).not.toThrow();
    } finally {
      document.createElement = prev;
    }
  });
});
