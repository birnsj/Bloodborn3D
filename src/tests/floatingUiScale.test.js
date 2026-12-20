/** @vitest-environment jsdom */
import { afterEach, describe, expect, it } from 'vitest';
import {
  correctFloatingResizeWrite,
  installFloatingUiScaleCorrection,
  isFloatingScaleTarget,
  layoutPxFromScreenWrite,
  screenRectToLayoutRect,
} from '../editor/layout/floatingUiScale.js';

function mountFloat({ scale = 0.85, layoutLeft = 80, layoutTop = 40, layoutW = 400, layoutH = 300 } = {}) {
  const app = document.createElement('div');
  app.className = 'bb-app';
  app.style.setProperty('--bb-ui-scale', String(scale));
  const host = document.createElement('div');
  host.className = 'dv-floating-overlay-host';
  const overlay = document.createElement('div');
  overlay.className = 'dv-resize-container';
  overlay.style.left = `${layoutLeft}px`;
  overlay.style.top = `${layoutTop}px`;
  overlay.style.width = `${layoutW}px`;
  overlay.style.height = `${layoutH}px`;
  const bar = document.createElement('div');
  bar.className = 'dv-void-container';
  const handle = document.createElement('div');
  handle.className = 'dv-resize-handle-bottomright';
  overlay.append(bar, handle);
  host.append(overlay);
  app.append(host);
  document.body.append(app);

  // Screen pixels: the shell's CSS scale shrinks every box.
  const hostScreen = { x: 10, y: 20, width: 1000 * scale, height: 700 * scale };
  const overlayScreen = {
    x: hostScreen.x + layoutLeft * scale,
    y: hostScreen.y + layoutTop * scale,
    width: layoutW * scale,
    height: layoutH * scale,
  };
  host.__screenRect = hostScreen;
  overlay.__screenRect = overlayScreen;
  return { app, host, overlay, bar, handle, layoutLeft, layoutTop, layoutW, layoutH };
}

describe('floating windows at UI scale', () => {
  let dispose = () => {};
  const nativeRect = HTMLElement.prototype.getBoundingClientRect;

  afterEach(() => {
    dispose();
    dispose = () => {};
    HTMLElement.prototype.getBoundingClientRect = nativeRect;
    document.body.innerHTML = '';
  });

  it('converts a screen rectangle into layout pixels', () => {
    const rect = screenRectToLayoutRect({ x: 85, y: 42.5, width: 340, height: 170 }, 0.85);
    expect(rect.x).toBeCloseTo(100);
    expect(rect.y).toBeCloseTo(50);
    expect(rect.width).toBeCloseTo(400);
    expect(rect.height).toBeCloseTo(200);
    expect(layoutPxFromScreenWrite(68, 0.85)).toBeCloseTo(80);
  });

  it('reports layout rectangles so a dock layout pass leaves float positions alone', () => {
    HTMLElement.prototype.getBoundingClientRect = function getBoundingClientRect() {
      const screen = this.__screenRect;
      if (!screen) return nativeRect.call(this);
      return new DOMRect(screen.x, screen.y, screen.width, screen.height);
    };
    const win = mountFloat();
    expect(isFloatingScaleTarget(win.overlay)).toBe(true);
    dispose = installFloatingUiScaleCorrection(window);

    // Dockview constrainBounds: write (overlay.left - host.left) back as CSS.
    for (let pass = 0; pass < 2; pass += 1) {
      const hostRect = win.host.getBoundingClientRect();
      const overlayRect = win.overlay.getBoundingClientRect();
      win.overlay.style.left = `${overlayRect.left - hostRect.left}px`;
      win.overlay.style.top = `${overlayRect.top - hostRect.top}px`;
      win.overlay.style.width = `${overlayRect.width}px`;
      win.overlay.style.height = `${overlayRect.height}px`;
    }

    expect(win.overlay.style.left).toBe('80px');
    expect(win.overlay.style.top).toBe('40px');
    expect(win.overlay.style.width).toBe('400px');
    expect(win.overlay.style.height).toBe('300px');
  });

  it('leaves screen rectangles unchanged at 100% scale', () => {
    HTMLElement.prototype.getBoundingClientRect = function getBoundingClientRect() {
      const screen = this.__screenRect;
      if (!screen) return nativeRect.call(this);
      return new DOMRect(screen.x, screen.y, screen.width, screen.height);
    };
    const win = mountFloat({ scale: 1 });
    dispose = installFloatingUiScaleCorrection(window);
    const rect = win.overlay.getBoundingClientRect();
    expect(rect.left).toBeCloseTo(10 + 80);
    expect(rect.width).toBeCloseTo(400);
  });

  it('keeps screen rectangles during a tab-bar drag so pointer math stays in screen pixels', () => {
    HTMLElement.prototype.getBoundingClientRect = function getBoundingClientRect() {
      const screen = this.__screenRect;
      if (!screen) return nativeRect.call(this);
      return new DOMRect(screen.x, screen.y, screen.width, screen.height);
    };
    const win = mountFloat();
    dispose = installFloatingUiScaleCorrection(window);
    win.bar.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0 }));
    const rect = win.overlay.getBoundingClientRect();
    expect(rect.width).toBeCloseTo(400 * 0.85);
    window.dispatchEvent(new PointerEvent('pointerup', { bubbles: true }));
    expect(win.overlay.getBoundingClientRect().width).toBeCloseTo(400);
  });

  it('converts a resize write from screen pixels back to layout pixels', () => {
    const win = mountFloat();
    // Dockview resize wrote the on-screen size and offset.
    win.overlay.style.left = `${80 * 0.85}px`;
    win.overlay.style.top = `${40 * 0.85}px`;
    win.overlay.style.width = `${400 * 0.85}px`;
    win.overlay.style.height = `${300 * 0.85}px`;
    expect(correctFloatingResizeWrite(win.overlay, 0.85)).toBe(true);
    expect(parseFloat(win.overlay.style.left)).toBeCloseTo(80);
    expect(parseFloat(win.overlay.style.top)).toBeCloseTo(40);
    expect(parseFloat(win.overlay.style.width)).toBeCloseTo(400);
    expect(parseFloat(win.overlay.style.height)).toBeCloseTo(300);
  });
});
