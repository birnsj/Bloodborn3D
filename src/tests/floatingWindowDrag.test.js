// @vitest-environment jsdom
/** Moving and resizing floating windows: release, pointer cancel and unmount all let go. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, createElement as h } from 'react';
import { cleanupMounted, mount } from './helpers/reactTestUtils.js';
import { startPointerDrag } from '../ui/pointerDrag.js';
import { parseCssPx, readUiScale } from '../ui/uiScale.js';
import { useWindowGeometry } from '../editor/modularPieces/useWindowGeometry.js';

const STORAGE_KEY = 'bb.modularPieces.window.v2';

const pointer = (target, type, x = 0, y = 0) => act(async () => {
  target.dispatchEvent(new MouseEvent(type, {
    bubbles: true, cancelable: true, button: 0, clientX: x, clientY: y,
  }));
});

function Window() {
  const win = useWindowGeometry({ allowMove: true, allowResize: true });
  return h('div', { style: win.style, onPointerDown: win.onDragStart }, 'bar');
}

afterEach(async () => {
  await cleanupMounted();
  document.body.innerHTML = '';
});

describe('pointer drag', () => {
  it.each(['pointerup', 'pointercancel'])('%s ends it once', async (type) => {
    const onMove = vi.fn();
    const onEnd = vi.fn();
    startPointerDrag({ onMove, onEnd });
    await pointer(window, 'pointermove');
    await pointer(window, type);
    await pointer(window, 'pointermove');
    await pointer(window, 'pointerup');
    expect(onMove).toHaveBeenCalledTimes(1);
    expect(onEnd).toHaveBeenCalledTimes(1);
  });

  it('a window that unmounts mid-drag stops listening and keeps where it was', async () => {
    const view = await mount(h(Window));
    const bar = view.container.firstChild;
    const left = parseCssPx(bar.style.left);
    await pointer(bar, 'pointerdown', 100, 100);
    await pointer(window, 'pointermove', 130, 100);
    expect(parseCssPx(bar.style.left)).toBe(left + 30);
    const remove = vi.spyOn(window, 'removeEventListener');
    await view.unmount();
    expect(remove.mock.calls.map(([type]) => type))
      .toEqual(expect.arrayContaining(['pointermove', 'pointerup', 'pointercancel']));
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY)).x).toBe(left + 30);
    remove.mockRestore();
  });
});

describe('UI scale', () => {
  it('reads the scale of the surrounding editor shell, 1 outside it', () => {
    document.body.innerHTML = '<div class="bb-app" style="--bb-ui-scale: 0.85"><i></i></div><b></b>';
    expect(readUiScale(document.querySelector('i'))).toBe(0.85);
    expect(readUiScale(document.querySelector('b'))).toBe(1);
    expect(readUiScale(null)).toBe(1);
  });
});
