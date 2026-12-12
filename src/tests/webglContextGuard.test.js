import { describe, expect, it, vi } from 'vitest';
import { guardWebGLContext } from '../runtime/webglContextGuard.js';

function fakeCanvas() {
  const listeners = new Map();
  return {
    listeners,
    addEventListener(type, fn) { listeners.set(type, fn); },
    removeEventListener(type, fn) { if (listeners.get(type) === fn) listeners.delete(type); },
  };
}

describe('webglContextGuard', () => {
  it('cancels context loss so the browser can restore it, and reports both ways', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const canvas = fakeCanvas();
    const onLost = vi.fn();
    const onRestored = vi.fn();
    const guard = guardWebGLContext({ domElement: canvas }, { onLost, onRestored });

    const event = { preventDefault: vi.fn() };
    canvas.listeners.get('webglcontextlost')(event);
    expect(event.preventDefault).toHaveBeenCalledTimes(1);
    expect(guard.isLost()).toBe(true);
    expect(onLost).toHaveBeenCalledTimes(1);

    canvas.listeners.get('webglcontextrestored')({});
    expect(guard.isLost()).toBe(false);
    expect(onRestored).toHaveBeenCalledTimes(1);
  });

  it('removes its listeners on dispose and tolerates a missing canvas', () => {
    const canvas = fakeCanvas();
    guardWebGLContext({ domElement: canvas }).dispose();
    expect(canvas.listeners.size).toBe(0);
    expect(guardWebGLContext({}).isLost()).toBe(false);
    expect(() => guardWebGLContext(null).dispose()).not.toThrow();
  });
});
