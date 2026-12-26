/** @vitest-environment jsdom */
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  installAssetClosePrompt,
  registerAssetCloseGuard,
  resetAssetCloseGuardsForTests,
} from '../editor/persistence/assetCloseGuard.js';
import {
  assetTabContextMenuItems,
  attachAssetTabClose,
} from '../editor/layout/assetTabClose.js';

afterEach(() => {
  resetAssetCloseGuardsForTests();
  document.body.replaceChildren();
});

function tabHost(panelId) {
  const host = document.createElement('div');
  const tab = document.createElement('div');
  tab.className = 'dv-tab';
  tab.dataset.tabPanelId = panelId;
  const action = document.createElement('div');
  action.className = 'dv-default-tab-action';
  tab.appendChild(action);
  host.appendChild(tab);
  document.body.appendChild(host);
  return { host, action };
}

describe('asset tab close', () => {
  it('lets a clean docked tab close immediately', () => {
    const closed = [];
    const panel = { id: 'materialEditor', group: { api: { location: { type: 'grid' } } } };
    const api = {
      getPanel: (id) => (id === 'materialEditor' ? panel : null),
      removePanel: (item) => closed.push(item.id),
    };
    registerAssetCloseGuard('materialEditor', {
      label: 'Material',
      isDirty: () => false,
      save: vi.fn(),
    });
    const { host, action } = tabHost('materialEditor');
    const detach = attachAssetTabClose(api, host);
    const click = new MouseEvent('click', { bubbles: true, cancelable: true });
    action.dispatchEvent(click);
    expect(click.defaultPrevented).toBe(false);
    expect(closed).toEqual([]);
    detach();
  });

  it('asks before a dirty docked tab closes and does not save on Don\'t Save', async () => {
    const save = vi.fn();
    const closed = [];
    const panel = { id: 'materialEditor', group: { api: { location: { type: 'grid' } } } };
    const api = {
      getPanel: (id) => (id === 'materialEditor' ? panel : null),
      removePanel: (item) => closed.push(item.id),
    };
    registerAssetCloseGuard('materialEditor', {
      label: 'Material',
      isDirty: () => true,
      save,
    });
    installAssetClosePrompt(async () => 'discard');
    const { host, action } = tabHost('materialEditor');
    const detach = attachAssetTabClose(api, host);
    const click = new MouseEvent('click', { bubbles: true, cancelable: true });
    action.dispatchEvent(click);
    expect(click.defaultPrevented).toBe(true);
    expect(closed).toEqual([]);
    await vi.waitFor(() => expect(closed).toEqual(['materialEditor']));
    expect(save).not.toHaveBeenCalled();
    detach();
  });

  it('keeps a dirty tab open when the prompt is cancelled', async () => {
    const closed = [];
    const panel = { id: 'skyboxEditor', group: { api: { location: { type: 'grid' } } } };
    const api = {
      getPanel: () => panel,
      removePanel: (item) => closed.push(item.id),
    };
    registerAssetCloseGuard('skyboxEditor', {
      label: 'Skybox',
      isDirty: () => true,
      save: vi.fn(),
    });
    installAssetClosePrompt(async () => 'cancel');
    const { host, action } = tabHost('skyboxEditor');
    const detach = attachAssetTabClose(api, host);
    action.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    await Promise.resolve();
    await Promise.resolve();
    expect(closed).toEqual([]);
    detach();
  });

  it('routes the tab menu Close through the same prompt', async () => {
    const save = vi.fn();
    const closed = [];
    const panel = {
      id: 'particleEditor',
      group: { api: { location: { type: 'grid' } }, panels: [] },
    };
    panel.group.panels = [panel];
    const api = {
      getPanel: () => panel,
      removePanel: (item) => closed.push(item.id),
    };
    registerAssetCloseGuard('particleEditor', {
      label: 'Particle system',
      isDirty: () => true,
      save,
    });
    installAssetClosePrompt(async () => 'save');
    const items = assetTabContextMenuItems(api, panel);
    const close = items.find((item) => item.label === 'Close');
    close.action();
    await vi.waitFor(() => expect(closed).toEqual(['particleEditor']));
    expect(save).toHaveBeenCalledTimes(1);
  });
});
