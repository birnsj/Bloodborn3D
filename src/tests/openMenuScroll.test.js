/** @vitest-environment jsdom */
/**
 * Open menus stay inside the window, keep a tighter existing height cap, and
 * scroll the current choice into view.
 */
import { afterEach, describe, expect, it } from 'vitest';
import {
  fitOpenMenu,
  isOpenMenuEventTarget,
  openMenuMaxHeight,
  placeOpenMenuFlyout,
  scrollOpenMenuSelection,
} from '../ui/openMenuScroll.js';

function menuAt({ top = 40, height = 400 } = {}) {
  const menu = document.createElement('div');
  menu.getBoundingClientRect = () => ({
    top,
    bottom: top + height,
    left: 20,
    right: 220,
    width: 200,
    height,
    x: 20,
    y: top,
    toJSON() {},
  });
  document.body.appendChild(menu);
  return menu;
}

afterEach(() => {
  document.body.replaceChildren();
});

describe('open menu scroll', () => {
  it('caps a menu that would run past the bottom of the window', () => {
    const menu = menuAt({ top: 40, height: 900 });
    const maxHeight = openMenuMaxHeight(menu);
    expect(maxHeight).toBeGreaterThanOrEqual(96);
    expect(maxHeight).toBeLessThan(window.innerHeight);
    expect(fitOpenMenu(menu)).toBe(maxHeight);
    expect(menu.style.maxHeight).toBe(`${maxHeight}px`);
  });

  it('keeps a tighter height the menu already set', () => {
    const menu = menuAt({ top: 40 });
    menu.style.maxHeight = '120px';
    expect(fitOpenMenu(menu)).toBe(120);
    expect(menu.style.maxHeight).toBe('120px');
  });

  it('scrolls the current choice into view', () => {
    const menu = document.createElement('div');
    const selected = document.createElement('button');
    selected.setAttribute('aria-selected', 'true');
    let scrolled = false;
    selected.scrollIntoView = () => { scrolled = true; };
    menu.appendChild(selected);
    document.body.appendChild(menu);
    scrollOpenMenuSelection(menu);
    expect(scrolled).toBe(true);
  });

  it('places a flyout beside its row and keeps it inside the host', () => {
    const host = document.createElement('div');
    const row = document.createElement('div');
    const flyout = document.createElement('div');
    host.getBoundingClientRect = () => ({
      top: 40, bottom: 240, left: 10, right: 210, width: 200, height: 200, x: 10, y: 40, toJSON() {},
    });
    row.getBoundingClientRect = () => ({
      top: 80, bottom: 104, left: 10, right: 210, width: 200, height: 24, x: 10, y: 80, toJSON() {},
    });
    flyout.getBoundingClientRect = () => ({
      top: 80, bottom: 200, left: 210, right: 390, width: 180, height: 120, x: 210, y: 80, toJSON() {},
    });
    document.body.append(host, row, flyout);
    placeOpenMenuFlyout(flyout, row, host, 'right');
    expect(flyout.style.position).toBe('absolute');
    expect(flyout.style.left).toBe('194px');
    expect(Number.parseFloat(flyout.style.top)).toBeGreaterThan(0);
  });

  it('recognizes a wheel target inside a menu or listbox', () => {
    const menu = document.createElement('div');
    menu.setAttribute('role', 'listbox');
    const option = document.createElement('button');
    menu.appendChild(option);
    document.body.appendChild(menu);
    expect(isOpenMenuEventTarget(option)).toBe(true);
    expect(isOpenMenuEventTarget(document.body)).toBe(false);
  });
});
