/** @vitest-environment jsdom */
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  applyHorizontalWheel,
  findHorizontalScrollPort,
  horizontalWheelDelta,
  installHorizontalBarScroll,
  isHorizontalScrollPort,
  onHorizontalBarWheel,
} from '../ui/horizontalBarScroll.js';

function makePort({ overflowX = 'auto', overflowY = 'hidden', scrollWidth = 400, clientWidth = 200, scrollHeight = 30, clientHeight = 30 } = {}) {
  const el = document.createElement('div');
  el.style.overflowX = overflowX;
  el.style.overflowY = overflowY;
  Object.defineProperty(el, 'scrollWidth', { configurable: true, value: scrollWidth });
  Object.defineProperty(el, 'clientWidth', { configurable: true, value: clientWidth });
  Object.defineProperty(el, 'scrollHeight', { configurable: true, value: scrollHeight });
  Object.defineProperty(el, 'clientHeight', { configurable: true, value: clientHeight });
  el.scrollLeft = 0;
  document.body.appendChild(el);
  return el;
}

afterEach(() => {
  document.body.replaceChildren();
});

describe('horizontal bar scroll', () => {
  it('maps a vertical wheel onto a horizontal overflow bar', () => {
    expect(horizontalWheelDelta({ deltaX: 0, deltaY: 40 })).toBe(40);
    expect(horizontalWheelDelta({ deltaX: 25, deltaY: 4 })).toBe(25);
    expect(horizontalWheelDelta({ deltaY: 40, ctrlKey: true })).toBe(0);
  });

  it('finds the overflowing horizontal bar under the pointer', () => {
    const bar = makePort();
    const child = document.createElement('button');
    bar.appendChild(child);
    expect(isHorizontalScrollPort(bar)).toBe(true);
    expect(findHorizontalScrollPort(child)).toBe(bar);
  });

  it('leaves a panel that also scrolls vertically alone', () => {
    const panel = makePort({ overflowY: 'auto', scrollHeight: 800, clientHeight: 200 });
    expect(isHorizontalScrollPort(panel)).toBe(false);
    expect(findHorizontalScrollPort(panel)).toBe(null);
  });

  it('moves the bar with the wheel and stops the event', () => {
    const bar = makePort();
    const event = {
      target: bar,
      deltaX: 0,
      deltaY: 50,
      defaultPrevented: false,
      preventDefault: vi.fn(),
    };
    expect(onHorizontalBarWheel(event)).toBe(true);
    expect(bar.scrollLeft).toBe(50);
    expect(event.preventDefault).toHaveBeenCalled();
  });

  it('leaves the wheel on an open menu that sits over the bar', () => {
    const bar = makePort();
    const menu = document.createElement('div');
    menu.setAttribute('role', 'listbox');
    const option = document.createElement('button');
    menu.appendChild(option);
    bar.appendChild(menu);
    const event = {
      target: option,
      deltaX: 0,
      deltaY: 50,
      defaultPrevented: false,
      preventDefault: vi.fn(),
    };
    expect(onHorizontalBarWheel(event)).toBe(false);
    expect(bar.scrollLeft).toBe(0);
  });

  it('does not steal the wheel from a form control on the bar', () => {
    const bar = makePort();
    const field = document.createElement('input');
    bar.appendChild(field);
    const event = {
      target: field,
      deltaX: 0,
      deltaY: 50,
      defaultPrevented: false,
      preventDefault: vi.fn(),
    };
    expect(onHorizontalBarWheel(event)).toBe(false);
    expect(bar.scrollLeft).toBe(0);
  });

  it('clamps at the ends of the bar', () => {
    const bar = makePort();
    bar.scrollLeft = 190;
    applyHorizontalWheel(bar, { deltaY: 40 });
    expect(bar.scrollLeft).toBe(200);
  });

  it('installs and removes the window wheel hook', () => {
    const bar = makePort();
    const stop = installHorizontalBarScroll(window);
    bar.dispatchEvent(new WheelEvent('wheel', { deltaY: 30, bubbles: true, cancelable: true }));
    expect(bar.scrollLeft).toBe(30);
    stop();
    bar.dispatchEvent(new WheelEvent('wheel', { deltaY: 30, bubbles: true, cancelable: true }));
    expect(bar.scrollLeft).toBe(30);
  });
});
