/** @vitest-environment jsdom */
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  applyFloatingTabDrop,
  bindFloatingTabDockApi,
  dockDropPositionResolver,
  dropPositionInRect,
  installFloatingTabDock,
  layoutDeltaFromPointer,
  refuseFloatingGroupDock,
  resetFloatingTabDockForTests,
  resolveFloatingTabDrop,
} from '../editor/layout/floatingTabDock.js';

afterEach(() => {
  resetFloatingTabDockForTests();
  document.body.replaceChildren();
  document.body.className = '';
});

describe('floating tab dock geometry', () => {
  const panel = { left: 100, top: 50, width: 200, height: 100 };

  it('splits a panel on the outer fifth and tabs in the middle', () => {
    const zones = ['left', 'right', 'top', 'bottom', 'center'];
    expect(dropPositionInRect(panel, 110, 100, zones)).toBe('left');
    expect(dropPositionInRect(panel, 290, 100, zones)).toBe('right');
    expect(dropPositionInRect(panel, 200, 55, zones)).toBe('top');
    expect(dropPositionInRect(panel, 200, 145, zones)).toBe('bottom');
    expect(dropPositionInRect(panel, 200, 100, zones)).toBe('center');
  });

  it('inserts a tab from either half of the tab', () => {
    const tab = { left: 40, top: 10, width: 80, height: 22 };
    expect(dropPositionInRect(tab, 50, 20, ['left', 'right'])).toBe('left');
    expect(dropPositionInRect(tab, 110, 20, ['left', 'right'])).toBe('right');
  });

  it('keeps the same hit when the layout size is scaled to the screen', () => {
    // 85% of a 200px layout panel is 170 screen px. A point 20 screen px
    // into the panel is inside the left edge only when width is the screen width.
    const screen = { left: 0, top: 0, width: 170, height: 85 };
    const layoutMistaken = { left: 0, top: 0, width: 200, height: 100 };
    const zones = ['left', 'right', 'top', 'bottom', 'center'];
    expect(dropPositionInRect(screen, 20, 40, zones)).toBe('left');
    expect(dropPositionInRect(layoutMistaken, 20, 40, zones)).toBe('left');
    // Right edge: screen right zone starts at 170 * 0.8 = 136. Layout width
    // would not call 140 a right-edge hit (140/200 = 70%).
    expect(dropPositionInRect(screen, 140, 40, zones)).toBe('right');
    expect(dropPositionInRect(layoutMistaken, 140, 40, zones)).toBe('center');
  });

  it('converts pointer travel into layout pixels at the UI scale', () => {
    expect(layoutDeltaFromPointer(85, 17, 0.85)).toEqual({ left: 100, top: 20 });
    expect(layoutDeltaFromPointer(40, 10, 1)).toEqual({ left: 40, top: 10 });
  });

  it('scales Dockview layout sizes before choosing a drop side', () => {
    const app = document.createElement('div');
    app.className = 'bb-app';
    app.style.setProperty('--bb-ui-scale', '0.85');
    const target = document.createElement('div');
    app.append(target);
    document.body.append(app);
    const zones = new Set(['left', 'right', 'top', 'bottom', 'center']);
    // Layout width 200 → 170 on screen. x=140 is a right-edge hit at 85%.
    const resolved = dockDropPositionResolver.resolve({
      x: 140,
      y: 40,
      width: 200,
      height: 100,
      zones,
      event: { target },
    });
    expect(resolved?.position).toBe('right');
  });
});

describe('floating tab drop placement', () => {
  function mountDock() {
    const app = document.createElement('div');
    app.className = 'bb-app';
    app.style.setProperty('--bb-ui-scale', '1');

    const dock = document.createElement('div');
    dock.className = 'dv-dockview';
    dock.getBoundingClientRect = () => ({ left: 0, top: 0, width: 800, height: 600, right: 800, bottom: 600 });

    const groupRoot = document.createElement('div');
    groupRoot.className = 'dv-groupview';
    groupRoot.getBoundingClientRect = () => ({ left: 200, top: 40, width: 400, height: 400, right: 600, bottom: 440 });

    const header = document.createElement('div');
    header.className = 'dv-tabs-and-actions-container';
    header.getBoundingClientRect = () => ({ left: 200, top: 40, width: 400, height: 26, right: 600, bottom: 66 });

    const tab = document.createElement('div');
    tab.className = 'dv-tab';
    tab.dataset.tabPanelId = 'viewport';
    tab.getBoundingClientRect = () => ({ left: 200, top: 40, width: 80, height: 26, right: 280, bottom: 66 });

    const content = document.createElement('div');
    content.className = 'dv-content-container';

    header.append(tab);
    groupRoot.append(header, content);
    dock.append(groupRoot);

    const overlay = document.createElement('div');
    overlay.className = 'dv-resize-container';
    overlay.style.left = '20px';
    overlay.style.top = '20px';
    overlay.style.width = '240px';
    overlay.style.height = '180px';
    const floatTab = document.createElement('div');
    floatTab.className = 'dv-tab';
    floatTab.dataset.tabPanelId = 'layers';
    floatTab.draggable = true;
    overlay.append(floatTab);

    app.append(dock, overlay);
    document.body.append(app);

    document.elementsFromPoint = () => [content];

    const viewport = { id: 'viewport', group: null, api: { setActive() {} } };
    const layersApi = { setActive: vi.fn(), moveTo: vi.fn() };
    const layers = { id: 'layers', group: null, api: layersApi };
    const gridGroup = {
      element: groupRoot,
      api: { location: { type: 'grid' }, locked: false },
    };
    const floatGroup = {
      element: overlay,
      api: { location: { type: 'floating' }, locked: false },
    };
    viewport.group = gridGroup;
    layers.group = floatGroup;

    const api = {
      element: dock,
      groups: [gridGroup, floatGroup],
      getPanel: (id) => (id === 'layers' ? layers : id === 'viewport' ? viewport : null),
      addGroup: vi.fn(() => ({ id: 'edge' })),
    };
    return { api, layers, layersApi, overlay, floatTab, content, tab, header };
  }

  it('docks onto the middle of a group as a tab', () => {
    const { api, layers, content } = mountDock();
    document.elementsFromPoint = () => [content];
    const drop = resolveFloatingTabDrop(api, layers, 400, 240, null);
    expect(drop?.kind).toBe('content');
    expect(drop?.position).toBe('center');
  });

  it('splits when the pointer is on a group edge', () => {
    const { api, layers, content } = mountDock();
    document.elementsFromPoint = () => [content];
    const drop = resolveFloatingTabDrop(api, layers, 210, 240, null);
    expect(drop?.position).toBe('left');
  });

  it('tabs into a group from its header', () => {
    const { api, layers, header } = mountDock();
    document.elementsFromPoint = () => [header];
    const drop = resolveFloatingTabDrop(api, layers, 360, 50, null);
    expect(drop?.kind).toBe('header');
    expect(drop?.position).toBe('center');
  });

  it('looks through a floating window to the layout behind it', () => {
    const { api, layers, overlay, content } = mountDock();
    const other = document.createElement('div');
    other.className = 'dv-resize-container';
    const otherTab = document.createElement('div');
    otherTab.className = 'dv-tab';
    otherTab.dataset.tabPanelId = 'textureEditor';
    other.append(otherTab);
    document.body.append(other);
    document.elementsFromPoint = () => [otherTab, content];
    const drop = resolveFloatingTabDrop(api, layers, 400, 240, overlay);
    expect(drop?.kind).toBe('content');
    expect(drop?.group).toBe(api.groups[0]);
    expect(drop?.position).toBe('center');
  });

  it('refuses a Dockview drop onto a floating group', () => {
    const event = {
      group: { api: { location: { type: 'floating' } } },
      prevented: false,
      preventDefault() { this.prevented = true; },
    };
    expect(refuseFloatingGroupDock(event)).toBe(true);
    expect(event.prevented).toBe(true);
    const grid = {
      group: { api: { location: { type: 'grid' } } },
      prevented: false,
      preventDefault() { this.prevented = true; },
    };
    expect(refuseFloatingGroupDock(grid)).toBe(false);
    expect(grid.prevented).toBe(false);
  });

  it('moves the panel with Dockview moveTo', () => {
    const { api, layers, layersApi } = mountDock();
    const group = api.groups[0];
    expect(applyFloatingTabDrop(api, layers, { kind: 'content', group, position: 'right' })).toBe(true);
    expect(layersApi.moveTo).toHaveBeenCalledWith({ group, position: 'right' });
  });
});

describe('floating tab drag', () => {
  it('moves the floating window with the tab and docks on release', () => {
    const app = document.createElement('div');
    app.className = 'bb-app';
    app.style.setProperty('--bb-ui-scale', '0.85');

    const dock = document.createElement('div');
    dock.getBoundingClientRect = () => ({ left: 0, top: 0, width: 680, height: 510, right: 680, bottom: 510 });
    const groupRoot = document.createElement('div');
    groupRoot.className = 'dv-groupview';
    groupRoot.getBoundingClientRect = () => ({ left: 100, top: 40, width: 400, height: 300, right: 500, bottom: 340 });
    const content = document.createElement('div');
    groupRoot.append(content);
    dock.append(groupRoot);

    const host = document.createElement('div');
    host.className = 'dv-floating-overlay-host';
    Object.defineProperty(host, 'clientWidth', { value: 800 });
    Object.defineProperty(host, 'clientHeight', { value: 600 });
    const overlay = document.createElement('div');
    overlay.className = 'dv-resize-container';
    overlay.style.left = '30px';
    overlay.style.top = '24px';
    Object.defineProperty(overlay, 'offsetWidth', { value: 200 });
    Object.defineProperty(overlay, 'offsetHeight', { value: 140 });
    Object.defineProperty(overlay, 'offsetLeft', { value: 30 });
    Object.defineProperty(overlay, 'offsetTop', { value: 24 });
    const tab = document.createElement('div');
    tab.className = 'dv-tab';
    tab.dataset.tabPanelId = 'layers';
    overlay.append(tab);
    host.append(overlay);
    app.append(dock, host);
    document.body.append(app);

    const moveTo = vi.fn();
    const floatGroup = { element: overlay, api: { location: { type: 'floating' } } };
    const gridGroup = { element: groupRoot, api: { location: { type: 'grid' } } };
    const panel = {
      id: 'layers',
      group: floatGroup,
      api: { moveTo, setActive() {} },
    };
    const api = {
      element: dock,
      groups: [gridGroup, floatGroup],
      getPanel: (id) => (id === 'layers' ? panel : null),
    };

    const dispose = installFloatingTabDock(window);
    const unbind = bindFloatingTabDockApi(api);
    document.elementsFromPoint = () => [content];

    tab.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0, clientX: 40, clientY: 30, pointerId: 1 }));
    window.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, clientX: 40 + 85, clientY: 30, pointerId: 1 }));
    // 85 screen px at 85% scale is 100 layout px.
    expect(overlay.style.left).toBe('130px');
    expect(overlay.style.top).toBe('24px');

    window.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, clientX: 300, clientY: 180, pointerId: 1 }));
    expect(moveTo).toHaveBeenCalledWith({ group: gridGroup, position: 'center' });

    unbind();
    dispose();
  });

  it('does not start a native drag from a floating tab', () => {
    const app = document.createElement('div');
    app.className = 'bb-app';
    const overlay = document.createElement('div');
    overlay.className = 'dv-resize-container';
    overlay.style.left = '10px';
    overlay.style.top = '10px';
    const tab = document.createElement('div');
    tab.className = 'dv-tab';
    tab.dataset.tabPanelId = 'layers';
    overlay.append(tab);
    app.append(overlay);
    document.body.append(app);

    const panel = {
      id: 'layers',
      group: { api: { location: { type: 'floating' } } },
      api: { moveTo() {}, setActive() {} },
    };
    const api = {
      element: app,
      groups: [],
      getPanel: () => panel,
    };
    const dispose = installFloatingTabDock(window);
    const unbind = bindFloatingTabDockApi(api);

    const dragStart = new Event('dragstart', { bubbles: true, cancelable: true });
    tab.dispatchEvent(dragStart);
    expect(dragStart.defaultPrevented).toBe(true);

    unbind();
    dispose();
  });
});
