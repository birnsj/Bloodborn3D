import { describe, expect, it, vi } from 'vitest';
import {
  createFloatingGrabTracker,
  forceFloatingOverlayLeftTop,
  readFloatingOverlayOrigin,
} from '../editor/layout/floatingDragGrab.js';
import { readUiScale } from '../ui/uiScale.js';

/** Minimal DOM stand-ins: overlay > tab-bar void, overlay > group. */
function makeWindow({
  left = '100px',
  top = '0px',
  offsetLeft = 100,
  offsetTop = 0,
  scale = 1,
} = {}) {
  const overlay = {
    style: { left, top, right: '', bottom: '' },
    offsetLeft,
    offsetTop,
    closest: (sel) => (sel === '.bb-app' ? { __scale: scale } : null),
  };
  const bar = { closest: (sel) => (sel === '.dv-resize-container' ? overlay : null) };
  const titleTarget = { closest: (sel) => (sel === '.dv-void-container' ? bar : null) };
  const groupElement = { closest: (sel) => (sel === '.dv-resize-container' ? overlay : null) };
  const bodyTarget = { closest: () => null };
  return { overlay, titleTarget, bodyTarget, group: { element: groupElement } };
}

const down = (target, x, y, button = 0) => ({ target, clientX: x, clientY: y, button });
const move = (x, y) => ({ clientX: x, clientY: y });

describe('floating window grab (tab bar)', () => {
  it('returns no position before a tab-bar press', () => {
    const tracker = createFloatingGrabTracker();
    const win = makeWindow();
    tracker.onPointerMove(move(50, 50));
    expect(tracker.transform({ group: win.group })).toBeUndefined();
  });

  it('places the window under the cursor from the press, not the first move', () => {
    const tracker = createFloatingGrabTracker();
    const win = makeWindow({ left: '100px', top: '40px' });
    tracker.onPointerDown(down(win.titleTarget, 300, 200));
    // A 20px first move: the old offset-on-first-move logic would lag by 20px here.
    tracker.onPointerMove(move(320, 200));
    expect(tracker.transform({ group: win.group })).toEqual({ left: 120, top: 40 });
    tracker.onPointerMove(move(500, 260));
    expect(tracker.transform({ group: win.group })).toEqual({ left: 300, top: 100 });
  });

  it('ignores presses outside the tab-bar move handle', () => {
    const tracker = createFloatingGrabTracker();
    const win = makeWindow();
    tracker.onPointerDown(down(win.bodyTarget, 300, 200));
    tracker.onPointerMove(move(400, 200));
    expect(tracker.transform({ group: win.group })).toBeUndefined();
  });

  it('ignores non-primary buttons', () => {
    const tracker = createFloatingGrabTracker();
    const win = makeWindow();
    tracker.onPointerDown(down(win.titleTarget, 300, 200, 2));
    tracker.onPointerMove(move(400, 200));
    expect(tracker.transform({ group: win.group })).toBeUndefined();
  });

  it('reads origin from offsetLeft/offsetTop when CSS left/top are auto (right/bottom anchor)', () => {
    expect(readFloatingOverlayOrigin({
      style: { left: 'auto', top: 'auto' },
      offsetLeft: 82,
      offsetTop: 70,
    })).toEqual({ left: 82, top: 70 });
    const tracker = createFloatingGrabTracker();
    const win = makeWindow({
      left: 'auto',
      top: 'auto',
      offsetLeft: 82,
      offsetTop: 70,
    });
    tracker.onPointerDown(down(win.titleTarget, 300, 200));
    tracker.onPointerMove(move(340, 240));
    expect(tracker.transform({ group: win.group })).toEqual({ left: 122, top: 110 });
  });

  it('does not move a different floating window', () => {
    const tracker = createFloatingGrabTracker();
    const dragged = makeWindow();
    const other = makeWindow({ left: '500px' });
    tracker.onPointerDown(down(dragged.titleTarget, 300, 200));
    tracker.onPointerMove(move(340, 200));
    expect(tracker.transform({ group: other.group })).toBeUndefined();
  });

  it('stops after pointer up', () => {
    const tracker = createFloatingGrabTracker();
    const win = makeWindow();
    tracker.onPointerDown(down(win.titleTarget, 300, 200));
    tracker.onPointerMove(move(340, 200));
    tracker.onPointerEnd();
    expect(tracker.transform({ group: win.group })).toBeUndefined();
  });

  it('divides pointer deltas by UI scale so layout left/top track the cursor', () => {
    const tracker = createFloatingGrabTracker();
    const win = makeWindow({ left: '100px', top: '40px', scale: 0.5 });
    // Stub getComputedStyle for this overlay's .bb-app.
    const prev = globalThis.getComputedStyle;
    globalThis.getComputedStyle = (el) => ({
      getPropertyValue: (name) => (name === '--bb-ui-scale' && el?.__scale != null
        ? String(el.__scale)
        : ''),
    });
    try {
      expect(readUiScale(win.overlay)).toBe(0.5);
      tracker.onPointerDown(down(win.titleTarget, 300, 200));
      // 40 screen px at 0.5 scale → 80 layout px.
      tracker.onPointerMove(move(340, 220));
      expect(tracker.transform({ group: win.group })).toEqual({ left: 180, top: 80 });
    } finally {
      globalThis.getComputedStyle = prev;
    }
  });

  it('forces left/top CSS after transform so dockview cannot keep a right/bottom flip', async () => {
    const tracker = createFloatingGrabTracker();
    const win = makeWindow({ left: '100px', top: '40px' });
    tracker.onPointerDown(down(win.titleTarget, 300, 200));
    tracker.onPointerMove(move(360, 220));
    // Simulate dockview flipping to right/bottom after our transform returns.
    const pos = tracker.transform({ group: win.group });
    expect(pos).toEqual({ left: 160, top: 60 });
    win.overlay.style.right = '12px';
    win.overlay.style.bottom = '8px';
    win.overlay.style.left = 'auto';
    win.overlay.style.top = 'auto';
    await Promise.resolve(); // flush microtask from transform
    expect(win.overlay.style.left).toBe('160px');
    expect(win.overlay.style.top).toBe('60px');
    expect(win.overlay.style.right).toBe('auto');
    expect(win.overlay.style.bottom).toBe('auto');
  });

  it('forceFloatingOverlayLeftTop clears right/bottom anchors', () => {
    const overlay = { style: { left: 'auto', top: 'auto', right: '20px', bottom: '10px' } };
    forceFloatingOverlayLeftTop(overlay, 40, 50);
    expect(overlay.style).toEqual({
      left: '40px',
      top: '50px',
      right: 'auto',
      bottom: 'auto',
    });
  });

  it('calls grab hooks on press and release', () => {
    const tracker = createFloatingGrabTracker();
    const onGrabStart = vi.fn();
    const onGrabEnd = vi.fn();
    tracker.setHooks({ onGrabStart, onGrabEnd });
    const win = makeWindow();
    tracker.onPointerDown(down(win.titleTarget, 300, 200));
    expect(onGrabStart).toHaveBeenCalledTimes(1);
    tracker.onPointerEnd();
    expect(onGrabEnd).toHaveBeenCalledTimes(1);
  });
});
