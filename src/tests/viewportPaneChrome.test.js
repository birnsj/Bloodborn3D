// @vitest-environment jsdom
/**
 * Pane chrome contract for the shared viewport/preview layout: Level panes get the full set of
 * controls, preview hosts (Characters / Animation / Skybox) use `layoutOnly` which keeps the
 * screen-split buttons and Reset but hides everything else (including Max).
 * Mounts the real component and drives it with real DOM clicks.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, createElement as h } from 'react';
import { createRoot } from 'react-dom/client';
import { ViewportPaneChrome } from '../editor/viewport/ViewportPaneChrome.jsx';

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

afterEach(async () => {
  await act(async () => { root?.unmount(); });
  container?.remove();
  root = null;
  container = null;
});

describe('ViewportPaneChrome', () => {
  it('full chrome exposes camera, grid, Reset and Max, and Reset calls back once', async () => {
    const handlers = await mount({});
    expect(container.textContent).toContain('Cam');
    expect(buttonByText('Grid')).toBeInstanceOf(HTMLButtonElement);
    expect(buttonByText('Max')).toBeInstanceOf(HTMLButtonElement);
    await act(async () => { buttonByText('Reset').click(); });
    expect(handlers.onResetCamera).toHaveBeenCalledTimes(1);
    await act(async () => { buttonByText('Max').click(); });
    expect(handlers.onToggleMaximize).toHaveBeenCalledTimes(1);
  });

  it('layoutOnly keeps Reset and the layout buttons but hides Cam / Grid / Max', async () => {
    const handlers = await mount({ layoutOnly: true });
    expect(container.querySelector('.bb-viewport-pane-chrome--layout-only')).toBeInstanceOf(HTMLElement);
    expect(buttonByText('Reset')).toBeInstanceOf(HTMLButtonElement);
    expect(buttonByText('Max')).toBeUndefined();
    expect(buttonByText('Grid')).toBeUndefined();
    expect(container.textContent).not.toContain('Cam');
    await act(async () => { buttonByText('Reset').click(); });
    expect(handlers.onResetCamera).toHaveBeenCalledTimes(1);
    expect(handlers.onToggleMaximize).not.toHaveBeenCalled();
  });

  it('layout buttons report the chosen mode and are disabled while maximized', async () => {
    const handlers = await mount({ layoutOnly: true });
    const quad = container.querySelector('button[title="Quad"], button[title="4 panes"]')
      || [...container.querySelectorAll('.bb-viewport-layout-btn')].at(-1);
    await act(async () => { quad.click(); });
    expect(handlers.onLayoutMode).toHaveBeenCalledTimes(1);
    expect(typeof handlers.onLayoutMode.mock.calls[0][0]).toBe('string');
    await act(async () => { root.unmount(); });
    container.remove();
    const maxed = await mount({ layoutOnly: true, maximized: true });
    const first = container.querySelector('.bb-viewport-layout-btn');
    expect(first.disabled).toBe(true);
    first.click();
    expect(maxed.onLayoutMode).not.toHaveBeenCalled();
  });
});
