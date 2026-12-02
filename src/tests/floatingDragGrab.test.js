import { describe, expect, it } from 'vitest';
import { createFloatingGrabTracker } from '../editor/layout/floatingDragGrab.js';

/** Minimal DOM stand-ins: overlay > titlebar, overlay > group. */
function makeWindow({ left = '100px', top = '0px' } = {}) {
  const overlay = { style: { left, top } };
  const bar = { closest: (sel) => (sel === '.dv-resize-container' ? overlay : null) };
  const titleTarget = { closest: (sel) => (sel === '.dv-floating-titlebar' ? bar : null) };
  const groupElement = { closest: (sel) => (sel === '.dv-resize-container' ? overlay : null) };
  const bodyTarget = { closest: () => null };
  return { overlay, titleTarget, bodyTarget, group: { element: groupElement } };
}

const down = (target, x, y, button = 0) => ({ target, clientX: x, clientY: y, button });
const move = (x, y) => ({ clientX: x, clientY: y });

describe('floating window grab (title bar)', () => {
  it('returns no position before a title-bar press', () => {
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

  it('ignores presses outside the title bar', () => {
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

  it('leaves bottom-anchored windows to dockview', () => {
    const tracker = createFloatingGrabTracker();
    const win = makeWindow({ top: 'auto' });
    tracker.onPointerDown(down(win.titleTarget, 300, 200));
    tracker.onPointerMove(move(400, 220));
    expect(tracker.transform({ group: win.group })).toBeUndefined();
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
});
