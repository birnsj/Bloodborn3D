// @vitest-environment jsdom
/**
 * Pane chrome contract for the shared viewport/preview layout: Level panes get Cam, View, Show,
 * layout splits, and Reset. Preview hosts (Characters / Animation / Skybox) use
 * `layoutOnly` which keeps Cam, View, layout chips, Show, Grid, Snap, and Reset. Show lists Grid snap.
 * Mounts the real component and drives it with real DOM clicks.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, createElement as h } from 'react';
import { createRoot } from 'react-dom/client';
import { ViewportPaneChrome } from '../editor/viewport/ViewportPaneChrome.jsx';
import {
  resetMeasuringRigStoreForTests,
  setMeasuringRigVisible,
} from '../editor/layout/measuringRigStore.js';
import { resetPreviewSkyPrefsForTests } from '../editor/materials/previewSkyPrefs.js';
import { resetPreviewStagePrefsForTests } from '../editor/materials/previewStagePrefs.js';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let root = null;
let container = null;

async function mount(props) {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  const handlers = {
    onResetCamera: vi.fn(),
    onToggleMaximize: vi.fn(),
    onLayoutMode: vi.fn(),
    onToggleShowFlag: vi.fn(),
    onToggleGridSnap: vi.fn(),
    onToggleShowGrid: vi.fn(),
  };
  const pane = { id: 'p1', cameraMode: 'perspective', displayMode: 'lit' };
  await act(async () => {
    root.render(h(ViewportPaneChrome, {
      pane, active: true, maximized: false, layoutMode: 'dual-h', ...handlers, ...props,
    }));
  });
  return handlers;
}

const buttonByText = (text) => [...container.querySelectorAll('button')]
  .find((b) => b.textContent.trim() === text);

const maximizeButton = () => container.querySelector('button[aria-label="Maximize"]');
const resetButton = () => container.querySelector('button[aria-label="Reset"]');

const showMenuItem = (label) => [...container.querySelectorAll('[role="menuitemcheckbox"]')]
  .find((b) => b.textContent.replace('✓', '').trim() === label);

async function openShowMenu() {
  await act(async () => {
    container.querySelector('button[aria-label="Show"]').click();
  });
}

afterEach(async () => {
  setMeasuringRigVisible(false);
  resetMeasuringRigStoreForTests();
  resetPreviewSkyPrefsForTests();
  resetPreviewStagePrefsForTests();
  await act(async () => { root?.unmount(); });
  container?.remove();
  root = null;
  container = null;
});

describe('ViewportPaneChrome', () => {
  it('full chrome exposes camera, Show, Reset and a maximize icon, and Reset calls back once', async () => {
    const handlers = await mount({});
    expect(container.textContent).toContain('Cam');
    expect(container.querySelector('button[aria-label="Show"]')).toBeInstanceOf(HTMLButtonElement);
    expect(buttonByText('Grid')).toBeUndefined();
    expect(buttonByText('Game')).toBeUndefined();
    expect(buttonByText('Fog')).toBeUndefined();
    expect(buttonByText('Flare')).toBeUndefined();
    expect(buttonByText('PP')).toBeUndefined();
    expect(buttonByText('Max')).toBeUndefined();
    expect(buttonByText('Measuring')).toBeUndefined();
    expect(maximizeButton()).toBeInstanceOf(HTMLButtonElement);
    expect(resetButton()).toBeInstanceOf(HTMLButtonElement);
    expect(resetButton().querySelector('svg')).toBeInstanceOf(SVGElement);
    expect(resetButton().textContent.trim()).toBe('');
    const gridButton = container.querySelector('button[aria-label="Grid"]');
    expect(gridButton).toBeInstanceOf(HTMLButtonElement);
    expect(gridButton.querySelector('svg')).toBeInstanceOf(SVGElement);
    expect(gridButton.getAttribute('aria-pressed')).toBe('true');
    await act(async () => { gridButton.click(); });
    expect(handlers.onToggleShowGrid).toHaveBeenCalledTimes(1);
    const snapButton = container.querySelector('button[aria-label="Grid snap"]');
    expect(snapButton).toBeInstanceOf(HTMLButtonElement);
    expect(snapButton.querySelector('svg')).toBeInstanceOf(SVGElement);
    expect(snapButton.getAttribute('aria-pressed')).toBe('true');
    await act(async () => { snapButton.click(); });
    expect(handlers.onToggleGridSnap).toHaveBeenCalledTimes(1);
    await openShowMenu();
    expect(showMenuItem('Grid snap').getAttribute('aria-checked')).toBe('true');
    await act(async () => { showMenuItem('Grid snap').click(); });
    expect(handlers.onToggleGridSnap).toHaveBeenCalledTimes(2);
    await act(async () => { resetButton().click(); });
    expect(handlers.onResetCamera).toHaveBeenCalledTimes(1);
    await act(async () => { maximizeButton().click(); });
    expect(handlers.onToggleMaximize).toHaveBeenCalledTimes(1);
  });

  it('layoutOnly keeps Cam, View, layout chips, Show, Reset and maximize without Level helper rows', async () => {
    const handlers = await mount({ layoutOnly: true });
    expect(container.querySelector('.bb-viewport-pane-chrome--layout-only')).toBeInstanceOf(HTMLElement);
    expect(container.textContent).toContain('Cam');
    expect(container.textContent).toContain('View');
    expect(container.querySelector('button[aria-label="Viewport layout"]')).toBeInstanceOf(HTMLButtonElement);
    expect(container.querySelectorAll('.bb-viewport-layout-btn')).toHaveLength(0);
    expect(resetButton()).toBeInstanceOf(HTMLButtonElement);
    expect(resetButton().querySelector('svg')).toBeInstanceOf(SVGElement);
    expect(resetButton().textContent.trim()).toBe('');
    expect(container.querySelector('button[aria-label="Grid"]')).toBeInstanceOf(HTMLButtonElement);
    expect(container.querySelector('button[aria-label="Grid snap"]')).toBeInstanceOf(HTMLButtonElement);
    expect(container.querySelector('button[aria-label="Show"]')).toBeInstanceOf(HTMLButtonElement);
    expect(buttonByText('Measuring')).toBeUndefined();
    expect(maximizeButton()).toBeInstanceOf(HTMLButtonElement);
    expect(buttonByText('Grid')).toBeUndefined();
    expect(buttonByText('Fog')).toBeUndefined();
    expect(buttonByText('Flare')).toBeUndefined();
    expect(buttonByText('PP')).toBeUndefined();
    expect(buttonByText('Rig')).toBeUndefined();
    await openShowMenu();
    expect(showMenuItem('Measuring')).toBeInstanceOf(HTMLButtonElement);
    expect(showMenuItem('Grid snap').getAttribute('aria-checked')).toBe('true');
    expect(showMenuItem('Grid')).toBeUndefined();
    expect(showMenuItem('Fog')).toBeUndefined();
    await act(async () => { resetButton().click(); });
    expect(handlers.onResetCamera).toHaveBeenCalledTimes(1);
    await act(async () => { maximizeButton().click(); });
    expect(handlers.onToggleMaximize).toHaveBeenCalledTimes(1);
  });

  it('Show lists Grid snap on by default and can show the off state', async () => {
    await mount({});
    expect(container.querySelector('button[aria-label="Grid"]').getAttribute('aria-pressed')).toBe('true');
    expect(container.querySelector('button[aria-label="Grid snap"]').getAttribute('aria-pressed')).toBe('true');
    await openShowMenu();
    expect(showMenuItem('Grid snap').getAttribute('aria-checked')).toBe('true');
    await act(async () => { root.unmount(); });
    container.remove();
    await mount({ gridSnap: false, showGrid: false });
    expect(container.querySelector('button[aria-label="Grid"]').getAttribute('aria-pressed')).toBe('false');
    expect(container.querySelector('button[aria-label="Grid snap"]').getAttribute('aria-pressed')).toBe('false');
    await openShowMenu();
    expect(showMenuItem('Grid snap').getAttribute('aria-checked')).toBe('false');
  });

  it('caps the Show list to the pane so later rows stay reachable', async () => {
    const pane = document.createElement('div');
    pane.className = 'bb-viewport-pane';
    document.body.appendChild(pane);
    container = document.createElement('div');
    pane.appendChild(container);
    root = createRoot(container);
    await act(async () => {
      root.render(h(ViewportPaneChrome, {
        pane: { id: 'p1', cameraMode: 'perspective', displayMode: 'lit' },
        active: true,
        maximized: false,
        layoutMode: 'quad',
      }));
    });
    const proto = HTMLElement.prototype;
    const original = proto.getBoundingClientRect;
    proto.getBoundingClientRect = function getBoundingClientRect() {
      if (this.classList?.contains('bb-viewport-pane')) {
        return { top: 0, bottom: 220, left: 0, right: 400, width: 400, height: 220, x: 0, y: 0, toJSON() {} };
      }
      if (this.classList?.contains('bb-viewport-pane-menu__list--show')) {
        return { top: 36, bottom: 36, left: 200, right: 388, width: 188, height: 0, x: 200, y: 36, toJSON() {} };
      }
      return original.call(this);
    };
    try {
      await openShowMenu();
      const list = container.querySelector('.bb-viewport-pane-menu__list--show');
      expect(list).toBeInstanceOf(HTMLElement);
      expect(list.style.maxHeight).toBe('176px');
      expect(showMenuItem('Measuring')).toBeInstanceOf(HTMLButtonElement);
      expect(showMenuItem('Post Processing')).toBeInstanceOf(HTMLButtonElement);
    } finally {
      proto.getBoundingClientRect = original;
      pane.remove();
    }
  });

  it('hides the maximize icon when the pane already fills the display', async () => {
    await mount({ layoutMode: 'single' });
    expect(maximizeButton()).toBeNull();
    await act(async () => { root.unmount(); });
    container.remove();
    await mount({ maximized: true, layoutMode: 'quad' });
    expect(maximizeButton()).toBeNull();
  });

  it('Visual FX Show lists Orbit / Floor / Pivot and a split pane shows Maximize', async () => {
    await mount({ layoutOnly: true, previewChips: 'particles', layoutMode: 'quad' });
    expect(container.textContent).toContain('Cam');
    expect(container.textContent).toContain('View');
    expect(container.querySelector('button[aria-label="Viewport layout"]')).toBeInstanceOf(HTMLButtonElement);
    expect(maximizeButton()).toBeInstanceOf(HTMLButtonElement);
    expect(resetButton()).toBeInstanceOf(HTMLButtonElement);
    await openShowMenu();
    expect(showMenuItem('Orbit')).toBeInstanceOf(HTMLButtonElement);
    expect(showMenuItem('Floor')).toBeInstanceOf(HTMLButtonElement);
    expect(showMenuItem('Pivot')).toBeInstanceOf(HTMLButtonElement);
    expect(showMenuItem('Fog')).toBeInstanceOf(HTMLButtonElement);
    expect(showMenuItem('Post Processing')).toBeInstanceOf(HTMLButtonElement);
    expect(showMenuItem('Lights')).toBeUndefined();
  });

  it('Avatars Show lists Rig / Orbit and omits Level helper rows', async () => {
    await mount({ layoutOnly: true, previewChips: 'characters' });
    expect(buttonByText('Rig')).toBeUndefined();
    expect(buttonByText('Weights')).toBeUndefined();
    expect(buttonByText('Orbit')).toBeUndefined();
    expect(buttonByText('Sky')).toBeUndefined();
    expect(buttonByText('Camera')).toBeUndefined();
    expect(buttonByText('Measuring')).toBeUndefined();
    expect(container.querySelector('button[aria-label="Show"]')).toBeInstanceOf(HTMLButtonElement);
    expect(buttonByText('Grid')).toBeUndefined();
    await openShowMenu();
    expect(showMenuItem('Rig')).toBeInstanceOf(HTMLButtonElement);
    expect(showMenuItem('Weights')).toBeInstanceOf(HTMLButtonElement);
    expect(showMenuItem('Orbit')).toBeInstanceOf(HTMLButtonElement);
    expect(showMenuItem('Sky')).toBeInstanceOf(HTMLButtonElement);
    expect(showMenuItem('Camera')).toBeInstanceOf(HTMLButtonElement);
    expect(showMenuItem('Measuring')).toBeInstanceOf(HTMLButtonElement);
    expect(showMenuItem('Lights')).toBeUndefined();
    expect(showMenuItem('Grid')).toBeUndefined();
  });

  it('the layout dropdown shows image chips and stays usable while maximized', async () => {
    const handlers = await mount({ layoutOnly: true });
    const chip = container.querySelector('button[aria-label="Viewport layout"]');
    expect(chip.querySelector('.bb-viewport-layout-glyph')).toBeInstanceOf(SVGElement);
    await act(async () => { chip.click(); });
    const chips = container.querySelectorAll('.bb-viewport-layout-menu .bb-viewport-layout-btn');
    expect(chips).toHaveLength(5);
    const quad = container.querySelector('.bb-viewport-layout-menu button[aria-label="Four Panes"]');
    expect(quad.querySelector('.bb-viewport-layout-glyph')).toBeInstanceOf(SVGElement);
    await act(async () => { quad.click(); });
    expect(handlers.onLayoutMode).toHaveBeenCalledWith('quad');
    await act(async () => { root.unmount(); });
    container.remove();
    const maxed = await mount({ layoutOnly: true, maximized: true, layoutMode: 'quad' });
    const maxedChip = container.querySelector('button[aria-label="Viewport layout"]');
    expect(maxedChip.disabled).toBe(false);
    await act(async () => { maxedChip.click(); });
    const one = container.querySelector('.bb-viewport-layout-menu button[aria-label="One Pane"]');
    await act(async () => { one.click(); });
    expect(maxed.onLayoutMode).toHaveBeenCalledWith('single');
  });

  it('lists Untextured on the View chip', async () => {
    await mount({});
    const view = [...container.querySelectorAll('button')]
      .find((b) => b.textContent.includes('View'));
    expect(view).toBeInstanceOf(HTMLButtonElement);
    await act(async () => { view.click(); });
    const labels = [...container.querySelectorAll('[role="menuitemradio"]')]
      .map((b) => b.textContent.replace('✓', '').trim());
    expect(labels).toContain('Untextured');
    expect(labels).not.toContain('Textured');
  });

  it('omits Show Flare / Post Processing when the pane mode cannot use them', async () => {
    const onToggleShowFlag = vi.fn();
    await mount({
      pane: {
        id: 'p1',
        cameraMode: 'top',
        displayMode: 'wireframe',
        showLensflare: true,
        showPostProcessing: true,
      },
      onToggleShowFlag,
    });
    await openShowMenu();
    const fog = showMenuItem('Fog');
    expect(showMenuItem('Flare')).toBeUndefined();
    expect(showMenuItem('Post Processing')).toBeUndefined();
    expect(fog.disabled).toBe(false);
    await act(async () => { fog.click(); });
    expect(onToggleShowFlag).toHaveBeenCalledWith('showFog');
  });

  it('keeps Show Flare / Post Processing enabled in perspective Lit', async () => {
    await mount({
      pane: {
        id: 'p1',
        cameraMode: 'perspective',
        displayMode: 'lit',
        showLensflare: true,
        showPostProcessing: true,
      },
    });
    await openShowMenu();
    expect(showMenuItem('Flare').disabled).toBe(false);
    expect(showMenuItem('Post Processing').disabled).toBe(false);
    expect(showMenuItem('Flare').getAttribute('aria-checked')).toBe('true');
    expect(showMenuItem('Post Processing').getAttribute('aria-checked')).toBe('true');
  });

  it('Show menu writes Grid / Game / helper flags', async () => {
    const onToggleShowFlag = vi.fn();
    await mount({
      pane: {
        id: 'p1',
        cameraMode: 'perspective',
        displayMode: 'lit',
        showGrid: false,
        gameView: false,
        showLights: false,
        showFog: true,
        showLensflare: true,
        showPostProcessing: true,
      },
      onToggleShowFlag,
    });
    await openShowMenu();
    const lights = showMenuItem('Lights');
    const grid = showMenuItem('Grid');
    const game = showMenuItem('Game View');
    expect(lights.textContent.includes('✓')).toBe(false);
    expect(grid.textContent.includes('✓')).toBe(false);
    await act(async () => { lights.click(); });
    expect(onToggleShowFlag).toHaveBeenCalledWith('showLights');
    await act(async () => { grid.click(); });
    expect(onToggleShowFlag).toHaveBeenCalledWith('showGrid');
    await act(async () => { game.click(); });
    expect(onToggleShowFlag).toHaveBeenCalledWith('gameView');
    expect(showMenuItem('Measuring')).toBeInstanceOf(HTMLButtonElement);
  });
});
