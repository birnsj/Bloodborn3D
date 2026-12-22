// @vitest-environment jsdom
/**
 * Pane chrome contract for the shared viewport/preview layout: Level panes get Cam, View, Show,
 * layout splits, and Reset. Preview hosts (Characters / Animation / Skybox) use
 * `layoutOnly` which keeps Cam, View, screen-split buttons, Show, and Reset.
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
    await act(async () => { buttonByText('Reset').click(); });
    expect(handlers.onResetCamera).toHaveBeenCalledTimes(1);
    await act(async () => { maximizeButton().click(); });
    expect(handlers.onToggleMaximize).toHaveBeenCalledTimes(1);
  });

  it('layoutOnly keeps Cam, View, Show, Reset, maximize and layout buttons without Level helper rows', async () => {
    const handlers = await mount({ layoutOnly: true });
    expect(container.querySelector('.bb-viewport-pane-chrome--layout-only')).toBeInstanceOf(HTMLElement);
    expect(container.textContent).toContain('Cam');
    expect(container.textContent).toContain('View');
    expect(buttonByText('Reset')).toBeInstanceOf(HTMLButtonElement);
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
    expect(showMenuItem('Grid')).toBeUndefined();
    expect(showMenuItem('Fog')).toBeUndefined();
    await act(async () => { buttonByText('Reset').click(); });
    expect(handlers.onResetCamera).toHaveBeenCalledTimes(1);
    await act(async () => { maximizeButton().click(); });
    expect(handlers.onToggleMaximize).toHaveBeenCalledTimes(1);
  });

  it('hides the maximize icon when the pane already fills the display', async () => {
    await mount({ layoutMode: 'single' });
    expect(maximizeButton()).toBeNull();
    await act(async () => { root.unmount(); });
    container.remove();
    await mount({ maximized: true, layoutMode: 'quad' });
    expect(maximizeButton()).toBeNull();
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

  it('layout buttons report the chosen mode and stay usable while maximized', async () => {
    const handlers = await mount({ layoutOnly: true });
    const quad = container.querySelector('button[title="Quad"], button[title="4 panes"]')
      || [...container.querySelectorAll('.bb-viewport-layout-btn')].at(-1);
    await act(async () => { quad.click(); });
    expect(handlers.onLayoutMode).toHaveBeenCalledTimes(1);
    expect(typeof handlers.onLayoutMode.mock.calls[0][0]).toBe('string');
    await act(async () => { root.unmount(); });
    container.remove();
    const maxed = await mount({ layoutOnly: true, maximized: true, layoutMode: 'quad' });
    const first = container.querySelector('.bb-viewport-layout-btn');
    expect(first.disabled).toBe(false);
    await act(async () => { first.click(); });
    expect(maxed.onLayoutMode).toHaveBeenCalledTimes(1);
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
