/** @vitest-environment jsdom */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it, vi } from 'vitest';
import {
  FLOAT_CASCADE_ORIGIN,
  FLOAT_CASCADE_STEP,
  cascadeFloatingWindows,
  cascadeSlot,
} from '../editor/layout/cascadeFloatingWindows.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

function makeOverlay({ left, top, width = 400, height = 280, zIndex = '1' }) {
  const overlay = document.createElement('div');
  overlay.className = 'dv-resize-container';
  overlay.style.left = `${left}px`;
  overlay.style.top = `${top}px`;
  overlay.style.width = `${width}px`;
  overlay.style.height = `${height}px`;
  overlay.style.zIndex = zIndex;
  Object.defineProperty(overlay, 'offsetWidth', { value: width });
  Object.defineProperty(overlay, 'offsetHeight', { value: height });
  return overlay;
}

describe('cascade floating windows', () => {
  it('stacks slots by the shared cascade step and wraps when the host runs out of room', () => {
    expect(cascadeSlot(0, { width: 400, height: 280 }, { width: 900, height: 700 })).toEqual({
      left: FLOAT_CASCADE_ORIGIN,
      top: FLOAT_CASCADE_ORIGIN,
    });
    expect(cascadeSlot(2, { width: 400, height: 280 }, { width: 900, height: 700 })).toEqual({
      left: FLOAT_CASCADE_ORIGIN + 2 * FLOAT_CASCADE_STEP,
      top: FLOAT_CASCADE_ORIGIN + 2 * FLOAT_CASCADE_STEP,
    });
    const stillStepping = cascadeSlot(3, { width: 400, height: 280 }, { width: 500, height: 400 });
    expect(stillStepping).toEqual({
      left: FLOAT_CASCADE_ORIGIN + 3 * FLOAT_CASCADE_STEP,
      top: FLOAT_CASCADE_ORIGIN + 3 * FLOAT_CASCADE_STEP,
    });
    const wrapped = cascadeSlot(16, { width: 400, height: 280 }, { width: 500, height: 400 });
    expect(wrapped.left).toBeLessThan(FLOAT_CASCADE_ORIGIN + 16 * FLOAT_CASCADE_STEP);
    expect(wrapped.top).toBeLessThan(FLOAT_CASCADE_ORIGIN + 16 * FLOAT_CASCADE_STEP);
  });

  it('moves floating groups onto a cascade and leaves docked groups alone', () => {
    const host = document.createElement('div');
    host.className = 'dv-floating-overlay-host';
    Object.defineProperty(host, 'clientWidth', { value: 900 });
    Object.defineProperty(host, 'clientHeight', { value: 700 });

    const back = makeOverlay({ left: 200, top: 180, zIndex: '1' });
    const front = makeOverlay({ left: 40, top: 60, zIndex: '3' });
    host.append(back, front);

    const backPos = vi.fn();
    const frontPos = vi.fn();
    const backPanel = { group: { element: back } };
    const frontPanel = { group: { element: front } };
    back.closest = (sel) => (sel.includes('dv-resize-container') ? back : host);
    front.closest = (sel) => (sel.includes('dv-resize-container') ? front : host);

    const moved = cascadeFloatingWindows({
      floatingGroups: [
        {
          group: { activePanel: backPanel, panels: [backPanel] },
          overlay: { element: back },
          position: backPos,
        },
        {
          group: { activePanel: frontPanel, panels: [frontPanel] },
          overlay: { element: front },
          position: frontPos,
        },
      ],
      groups: [{ api: { location: { type: 'grid' } } }],
    });

    expect(moved).toBe(2);
    expect(backPos).toHaveBeenCalledWith({
      top: FLOAT_CASCADE_ORIGIN,
      left: FLOAT_CASCADE_ORIGIN,
    });
    expect(frontPos).toHaveBeenCalledWith({
      top: FLOAT_CASCADE_ORIGIN + FLOAT_CASCADE_STEP,
      left: FLOAT_CASCADE_ORIGIN + FLOAT_CASCADE_STEP,
    });
  });

  it('returns 0 when the dock has no floating windows', () => {
    expect(cascadeFloatingWindows(null)).toBe(0);
    expect(cascadeFloatingWindows({ groups: [] })).toBe(0);
  });

  it('puts Cascade on the Window menu', () => {
    const menu = readFileSync(join(root, 'editor/layout/AppMenuBar.jsx'), 'utf8');
    expect(menu).toContain('label="Cascade"');
    expect(menu).toContain('cascadeFloatingWindows');
    expect(menu).toContain('helpId="menu.cascade"');
    expect(menu).toContain('toolDockApiRef');
  });
});
