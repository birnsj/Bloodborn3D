import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  CONTENT_BROWSER_MIN_WIDTH,
  DOCK_PANEL_IDS,
  DOCK_PANELS,
  applyDefaultDockLayout,
  ensureContentBrowserWidth,
  dockLayoutFingerprint,
  isValidDockLayout,
  reopenPanel,
  closePanelByKey,
  getPanelVisibility,
  openMaterialEditorPanel,
  openTextureEditorPanel,
  openParticleEditorPanel,
  assetEditorFloatSize,
  fitOpenAssetEditorWindows,
  countFloatingAssetEditors,
  bringFloatingPanelToFront,
  isFloatingPanelFrontmost,
  ASSET_EDITOR_FLOAT_CASCADE_STEP,
  undockedFloatPosition,
  measureUndockedFloatSize,
  ASSET_EDITOR_MIN_SIZE,
  floatPanelFromDrop,
  floatPanelAt,
  finishTabTearOff,
  patchDockFloatingGroupApi,
  MIN_FLOAT_WIDTH,
  MIN_FLOAT_HEIGHT,
  TAB_TEAR_OFF_MIN_DIST_PX,
} from '../editor/layout/dockLayout.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
import {
  clearDockPanelDragTransfer,
  shouldSuppressOverlayDuringTabDrag,
} from '../editor/layout/dockTabTearOff.js';
import {
  DEFAULT_LAYOUT,
  LAYOUT_STORAGE,
  clampLayout,
  loadLayoutPrefs,
  saveLayoutPrefs,
} from '../editor/layout/layoutPrefs.js';

function createMockApi(existingIds = []) {
  const panels = new Map();
  for (const id of existingIds) {
    panels.set(id, {
      id,
      api: {
        width: 240,
        setActive: vi.fn(),
        close: vi.fn(),
        isMaximized: () => false,
        maximize: vi.fn(),
        exitMaximized: vi.fn(),
        setConstraints: vi.fn(),
        setSize: vi.fn(),
        group: { api: { setConstraints: vi.fn() } },
      },
    });
  }

  const api = {
    panels,
    clear: vi.fn(() => panels.clear()),
    addPanel: vi.fn((opts) => {
      const panel = {
        id: opts.id,
        api: {
          width: opts.initialWidth ?? 240,
          setActive: vi.fn(),
          close: vi.fn(),
          isMaximized: () => false,
          maximize: vi.fn(),
          exitMaximized: vi.fn(),
          setConstraints: vi.fn(),
          setSize: vi.fn(),
          group: { api: { setConstraints: vi.fn() } },
        },
      };
      panels.set(opts.id, panel);
      return panel;
    }),
    getPanel: vi.fn((id) => panels.get(id)),
    removePanel: vi.fn((panel) => {
      panels.delete(panel.id);
    }),
    toJSON: vi.fn(() => ({
      grid: {
        root: { type: 'branch', data: [] },
        height: 800,
        width: 1200,
        orientation: 'HORIZONTAL',
      },
      panels: Object.fromEntries(
        [...panels.keys()].map((id) => [id, { id, contentComponent: id === 'viewport' ? 'viewport' : id }]),
      ),
    })),
  };
  return api;
}

describe('dock layout defaults', () => {
  it('registers the Level Editor panels including Asset Viewer', () => {
    expect(DOCK_PANEL_IDS).toEqual([
      'viewport',
      'outliner',
      'details',
      'worldSettings',
      'content',
      'assetViewer',
      'layers',
      'askChatgpt',
      'textureEditor',
      'materialEditor',
      'prefabEditor',
      'particleEditor',
      'imageEditor',
      'skyboxEditor',
      'lensflareEditor',
      'charactersEditor',
      'animationEditor',
      'videoEditor',
    ]);
  });

  it('applies default arrangement: content left, outliner+details|world right, asset viewer under viewport', () => {
    const api = createMockApi();
    applyDefaultDockLayout(api);

    expect(api.clear).toHaveBeenCalled();
    // Asset Viewer last so it docks in the center column between side panels.
    expect(api.addPanel.mock.calls.map((c) => c[0].id)).toEqual([
      'viewport',
      'content',
      'outliner',
      'details',
      'worldSettings',
      'assetViewer',
    ]);
    expect(api.addPanel.mock.calls[1][0].position).toEqual({
      referencePanel: 'viewport',
      direction: 'left',
    });
    expect(api.addPanel.mock.calls[1][0].initialWidth).toBe(CONTENT_BROWSER_MIN_WIDTH);
    expect(api.addPanel.mock.calls[1][0].minimumWidth).toBe(CONTENT_BROWSER_MIN_WIDTH);
    expect(api.addPanel.mock.calls[2][0].position).toEqual({
      referencePanel: 'viewport',
      direction: 'right',
    });
    expect(api.addPanel.mock.calls[3][0].position).toEqual({
      referencePanel: 'outliner',
      direction: 'below',
    });
    expect(api.addPanel.mock.calls[4][0].position).toEqual({
      referencePanel: 'details',
      direction: 'within',
    });
    expect(api.addPanel.mock.calls[5][0].position).toEqual({
      referencePanel: 'viewport',
      direction: 'below',
    });
    // Viewport must not use dockview's always-renderer (overlay paints over side panels).
    expect(api.addPanel.mock.calls[0][0].renderer).toBeUndefined();
  });

  it('widens a restored Content Browser that is too narrow for Gallery', () => {
    const api = createMockApi(['viewport', 'content']);
    const content = api.getPanel('content');
    content.api.width = 220;

    ensureContentBrowserWidth(api);

    expect(content.api.group.api.setConstraints).toHaveBeenCalledWith({
      minimumWidth: CONTENT_BROWSER_MIN_WIDTH,
    });
    expect(content.api.setSize).toHaveBeenCalledWith({ width: CONTENT_BROWSER_MIN_WIDTH });
  });

  it('leaves a wide enough Content Browser at its current width', () => {
    const api = createMockApi(['viewport', 'content']);
    const content = api.getPanel('content');
    content.api.width = 360;

    ensureContentBrowserWidth(api);

    expect(content.api.group.api.setConstraints).toHaveBeenCalledWith({
      minimumWidth: CONTENT_BROWSER_MIN_WIDTH,
    });
    expect(content.api.setSize).not.toHaveBeenCalled();
  });

  it('reopens Content Browser at the Gallery-fit width', () => {
    const api = createMockApi(['viewport']);
    reopenPanel(api, 'content');
    expect(api.addPanel).toHaveBeenCalledWith(
      expect.objectContaining({
        id: 'content',
        position: { referencePanel: 'viewport', direction: 'left' },
        initialWidth: CONTENT_BROWSER_MIN_WIDTH,
        minimumWidth: CONTENT_BROWSER_MIN_WIDTH,
      }),
    );
  });

  it('validates serialized dock layouts and rejects garbage', () => {
    expect(isValidDockLayout(null)).toBe(false);
    expect(isValidDockLayout({})).toBe(false);
    expect(isValidDockLayout({
      grid: { root: { type: 'leaf' }, height: 1, width: 1, orientation: 'HORIZONTAL' },
      panels: {
        viewport: { id: 'viewport', contentComponent: 'viewport' },
      },
    })).toBe(true);
    expect(isValidDockLayout({
      grid: { root: { type: 'leaf' }, height: 1, width: 1, orientation: 'HORIZONTAL' },
      panels: {
        viewport: { id: 'viewport', contentComponent: 'wrong' },
      },
    })).toBe(false);
  });

  it('fingerprints layout panel ids for restore checks', () => {
    const fp = dockLayoutFingerprint({
      grid: { root: {}, height: 1, width: 1, orientation: 'VERTICAL' },
      panels: {
        viewport: { id: 'viewport', contentComponent: 'viewport' },
        outliner: { id: 'outliner', contentComponent: 'outliner' },
      },
      floatingGroups: [{ data: {} }],
    });
    expect(fp).toEqual({
      panelIds: ['outliner', 'viewport'],
      hasFloating: true,
      orientation: 'VERTICAL',
    });
  });
});

describe('dock panel open/close helpers', () => {
  it('reopens a missing outliner to the right of the viewport', () => {
    const api = createMockApi(['viewport']);
    reopenPanel(api, 'outliner');
    expect(api.addPanel).toHaveBeenCalledWith(
      expect.objectContaining({
        id: 'outliner',
        position: { referencePanel: 'viewport', direction: 'right' },
      }),
    );
  });

  it('opens Layers as a floating window at the top-right when requested', () => {
    const api = createMockApi(['viewport', 'outliner']);
    api.addFloatingGroup = vi.fn();
    reopenPanel(api, 'layers', { floating: true });
    expect(api.addFloatingGroup).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'layers' }),
      expect.objectContaining({ position: { top: 96, right: 24 }, inDragMode: false }),
    );
  });

  it('Show Layers always floats and does not consult openAlreadyTabbed', () => {
    const layout = readFileSync(join(root, 'editor/layout/LayoutContext.jsx'), 'utf8');
    expect(layout).toContain("floating: panelKey === 'layers'");
    expect(layout).toMatch(/Layers always opens floating/);
  });

  it('has a Layers toggle on the Level toolbar and not on the workspace bar', () => {
    const nav = readFileSync(join(root, 'editor/layout/WorkspaceNav.jsx'), 'utf8');
    const bar = readFileSync(join(root, 'editor/layout/LevelToolBar.jsx'), 'utf8');
    expect(nav).not.toContain("togglePanel('layersVisible')");
    expect(nav).not.toContain('Show or hide the Layers window');
    expect(bar).toContain("togglePanel('layersVisible')");
    expect(bar).toContain('Show or hide the Layers window');
    expect(bar).toContain('layout.layersVisible');
    expect(bar).toContain('IconLayers');
    expect(bar.indexOf('label="Layers"')).toBeGreaterThan(-1);
    expect(bar.indexOf('label="Layers"')).toBeLessThan(bar.indexOf('label="Grid"'));
  });

  it('Tools nav raises a buried float instead of closing it', () => {
    const nav = readFileSync(join(root, 'editor/layout/WorkspaceNav.jsx'), 'utf8');
    expect(nav).toContain('isFloatingPanelFrontmost');
    expect(nav).toContain('!isFloatingPanelFrontmost(panel)');
  });

  it('still docks Layers when the floating option is not set (restore path)', () => {
    const api = createMockApi(['viewport', 'outliner']);
    api.addFloatingGroup = vi.fn();
    reopenPanel(api, 'layers');
    expect(api.addFloatingGroup).not.toHaveBeenCalled();
    expect(api.addPanel).toHaveBeenCalledWith(expect.objectContaining({ id: 'layers' }));
  });

  it('does not close the viewport via closePanelByKey', () => {
    const api = createMockApi(['viewport', 'outliner']);
    closePanelByKey(api, 'viewport');
    expect(api.removePanel).not.toHaveBeenCalled();
    closePanelByKey(api, 'outliner');
    expect(api.removePanel).toHaveBeenCalled();
  });

  it('reports visibility from live dock api', () => {
    const api = createMockApi(['viewport', 'details']);
    expect(getPanelVisibility(api)).toEqual({
      outlinerVisible: false,
      detailsVisible: true,
      worldSettingsVisible: false,
      contentVisible: false,
      assetViewerVisible: false,
      layersVisible: false,
      askChatgptVisible: false,
      textureEditorVisible: false,
      materialEditorVisible: false,
      prefabEditorVisible: false,
      particleEditorVisible: false,
      imageEditorVisible: false,
      skyboxEditorVisible: false,
      lensflareEditorVisible: false,
      charactersEditorVisible: false,
      animationEditorVisible: false,
      videoEditorVisible: false,
      viewportMaximized: false,
    });
  });

  it('opens Material Editor as a floating tool window and refocuses it with the new title', () => {
    vi.stubGlobal('innerWidth', 1920);
    vi.stubGlobal('innerHeight', 1080);
    try {
      const api = createMockApi(['viewport']);
      api.addFloatingGroup = vi.fn();
      openMaterialEditorPanel(api, { name: 'Brick' });
      expect(api.addPanel).toHaveBeenCalledWith(
        expect.objectContaining({
          id: 'materialEditor',
          component: 'materialEditor',
          title: 'Brick',
          position: { referencePanel: 'viewport', direction: 'within' },
        }),
      );
      expect(api.addFloatingGroup).toHaveBeenCalledTimes(1);
      const [, floatOpts] = api.addFloatingGroup.mock.calls[0];
      expect(floatOpts.width).toBeGreaterThanOrEqual(720);
      expect(floatOpts.height).toBeGreaterThanOrEqual(480);
      expect(floatOpts.inDragMode).toBe(false);

      const existing = createMockApi(['viewport', 'materialEditor']);
      existing.addFloatingGroup = vi.fn();
      const panel = existing.getPanel('materialEditor');
      panel.api.setTitle = vi.fn();
      panel.group = { api: { location: { type: 'floating' }, width: 900, height: 700, setSize: vi.fn() } };
      openMaterialEditorPanel(existing, { name: 'Steel' });
      expect(existing.addPanel).not.toHaveBeenCalled();
      expect(existing.addFloatingGroup).not.toHaveBeenCalled();
      expect(existing.removePanel).not.toHaveBeenCalled();
      expect(panel.api.setTitle).toHaveBeenCalledWith('Steel');
      expect(panel.api.setActive).toHaveBeenCalled();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('keeps a floating Material Editor floating on reopen (Windows-style)', () => {
    const api = createMockApi(['viewport', 'materialEditor']);
    api.addFloatingGroup = vi.fn();
    const panel = api.getPanel('materialEditor');
    panel.group = { api: { location: { type: 'floating' }, width: 900, height: 700, setSize: vi.fn() } };
    panel.api.setTitle = vi.fn();
    openMaterialEditorPanel(api, { name: 'Steel' });
    expect(api.removePanel).not.toHaveBeenCalled();
    expect(api.addPanel).not.toHaveBeenCalled();
    expect(api.addFloatingGroup).not.toHaveBeenCalled();
    expect(panel.api.setActive).toHaveBeenCalled();
  });

  it('floats a Material Editor that a saved layout left docked', () => {
    vi.stubGlobal('innerWidth', 1920);
    vi.stubGlobal('innerHeight', 1080);
    try {
      const api = createMockApi(['viewport', 'materialEditor']);
      api.addFloatingGroup = vi.fn();
      const panel = api.getPanel('materialEditor');
      panel.group = { api: { location: { type: 'grid' } } };
      panel.api.setTitle = vi.fn();
      openMaterialEditorPanel(api, { name: 'Steel' });
      expect(api.removePanel).not.toHaveBeenCalled();
      expect(api.addPanel).not.toHaveBeenCalled();
      expect(api.addFloatingGroup).toHaveBeenCalledTimes(1);
      expect(api.addFloatingGroup.mock.calls[0][0]).toBe(panel);
      expect(panel.api.setTitle).toHaveBeenCalledWith('Steel');
      expect(panel.api.setActive).toHaveBeenCalled();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('Open floating windows already tabbed opens Material beside the Viewport', () => {
    const api = createMockApi(['viewport']);
    api.addFloatingGroup = vi.fn();
    openMaterialEditorPanel(api, { name: 'Steel' }, { openAlreadyTabbed: true });
    expect(api.addPanel).toHaveBeenCalledWith(
      expect.objectContaining({
        id: 'materialEditor',
        position: { referencePanel: 'viewport', direction: 'within' },
      }),
    );
    expect(api.addFloatingGroup).not.toHaveBeenCalled();
  });

  it('Open floating windows already tabbed redocks a floating Material Editor', () => {
    const api = createMockApi(['viewport', 'materialEditor']);
    api.addFloatingGroup = vi.fn();
    const existing = api.getPanel('materialEditor');
    existing.group = { api: { location: { type: 'floating' } } };
    openMaterialEditorPanel(api, { name: 'Steel' }, { openAlreadyTabbed: true });
    expect(api.removePanel).toHaveBeenCalledWith(existing);
    expect(api.addPanel).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'materialEditor' }),
    );
    expect(api.addFloatingGroup).not.toHaveBeenCalled();
  });

  it('Open floating windows already tabbed opens Texture beside the Viewport', () => {
    const api = createMockApi(['viewport']);
    api.addFloatingGroup = vi.fn();
    openTextureEditorPanel(api, { name: 'Brick_D' }, { openAlreadyTabbed: true });
    expect(api.addPanel).toHaveBeenCalledWith(
      expect.objectContaining({
        id: 'textureEditor',
        position: { referencePanel: 'viewport', direction: 'within' },
      }),
    );
    expect(api.addFloatingGroup).not.toHaveBeenCalled();
  });

  it('opens a second asset editor as its own floating window when the other is docked', () => {
    vi.stubGlobal('innerWidth', 1920);
    vi.stubGlobal('innerHeight', 1080);
    try {
      const api = createMockApi(['viewport', 'textureEditor']);
      api.addFloatingGroup = vi.fn();
      api.getPanel('textureEditor').group = { api: { location: { type: 'grid' } } };
      openMaterialEditorPanel(api, { name: 'Steel' });
      expect(api.addPanel).toHaveBeenCalledWith(
        expect.objectContaining({
          id: 'materialEditor',
          position: { referencePanel: 'viewport', direction: 'within' },
        }),
      );
      expect(api.addFloatingGroup).toHaveBeenCalledTimes(1);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('restores a saved Material Editor as a tab beside the Viewport tab', () => {
    const api = createMockApi(['viewport']);
    reopenPanel(api, 'materialEditor');
    expect(api.addPanel).toHaveBeenCalledWith(
      expect.objectContaining({
        id: 'materialEditor',
        position: { referencePanel: 'viewport', direction: 'within' },
      }),
    );
    expect(api.addPanel.mock.calls[0][0].floating).toBeUndefined();
  });

  it('reports the Material Editor as visible when its panel is open', () => {
    const api = createMockApi(['viewport', 'materialEditor']);
    expect(getPanelVisibility(api).materialEditorVisible).toBe(true);
  });

  it('measures a new float from the overlay when Dockview still reports a placeholder size', () => {
    expect(measureUndockedFloatSize(
      { api: { width: 100, height: 517 } },
      { offsetWidth: 720, offsetHeight: 517 },
    )).toEqual({ width: 720, height: 517 });
    expect(undockedFloatPosition(
      measureUndockedFloatSize({ api: { width: 100, height: 517 } }, { offsetWidth: 720, offsetHeight: 517 }),
      { width: 891, height: 738 },
    )).toEqual(undockedFloatPosition({ width: 720, height: 517 }, { width: 891, height: 738 }));
    expect(undockedFloatPosition({ width: 100, height: 517 }, { width: 891, height: 738 }).left).toBe(395);
  });

  it('centers an undocked window and keeps a margin around it', () => {
    expect(undockedFloatPosition(
      { width: 980, height: 630 },
      { width: 1400, height: 900 },
    )).toEqual({ left: 209, top: 134 });
    expect(undockedFloatPosition(
      { width: 980, height: 630 },
      { width: 1400, height: 900 },
      56,
    )).toEqual({ left: 265, top: 190 });
    expect(undockedFloatPosition({ width: 980, height: 630 }, null)).toEqual({ left: 24, top: 24 });
  });

  it('places a new float from the open size when Dockview still reports a placeholder', async () => {
    vi.stubGlobal('innerWidth', 1920);
    vi.stubGlobal('innerHeight', 1080);
    try {
      const api = createMockApi(['viewport']);
      api.width = 1400;
      api.height = 900;
      const position = vi.fn();
      const overlay = {
        offsetWidth: 100,
        offsetHeight: 100,
        classList: { contains: () => false },
        style: {},
      };
      overlay.closest = () => overlay;
      api.addPanel = vi.fn((opts) => {
        const group = {
          element: { closest: () => overlay },
          api: {
            width: 100,
            height: 100,
            location: { type: 'floating' },
            setConstraints: vi.fn(),
            setSize: vi.fn(),
          },
        };
        const panel = {
          id: opts.id,
          group,
          api: {
            width: 100,
            setActive: vi.fn(),
            close: vi.fn(),
            isMaximized: () => false,
            maximize: vi.fn(),
            exitMaximized: vi.fn(),
            setConstraints: vi.fn(),
            setSize: vi.fn(),
            group,
          },
        };
        api.panels.set(opts.id, panel);
        return panel;
      });
      api.addFloatingGroup = vi.fn((panel) => {
        api.floatingGroups = [{ group: panel.group, position }];
      });
      openTextureEditorPanel(api, { name: 'Brick_D' });
      await Promise.resolve();
      const size = assetEditorFloatSize({ width: 1920, height: 1080 }, 1, { width: 1400, height: 900 });
      const expected = undockedFloatPosition(size, { width: 1400, height: 900 });
      expect(position).toHaveBeenCalledWith(expected);
      expect(undockedFloatPosition({ width: 100, height: 100 }, { width: 1400, height: 900 }).left)
        .not.toBe(expected.left);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('opens Texture Editor as a floating tool window', () => {
    vi.stubGlobal('innerWidth', 1920);
    vi.stubGlobal('innerHeight', 1080);
    try {
      const api = createMockApi(['viewport']);
      api.addFloatingGroup = vi.fn();
      api.width = 1400;
      api.height = 900;
      openTextureEditorPanel(api, { name: 'Brick_D' });
      const size = assetEditorFloatSize({ width: 1920, height: 1080 }, 1, { width: 1400, height: 900 });
      expect(api.addPanel).toHaveBeenCalledWith(
        expect.objectContaining({
          id: 'textureEditor',
          component: 'textureEditor',
          title: 'Brick_D',
          position: { referencePanel: 'viewport', direction: 'within' },
        }),
      );
      expect(api.addFloatingGroup).toHaveBeenCalledTimes(1);
      expect(api.addFloatingGroup).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({
          ...size,
          position: undockedFloatPosition(size, { width: 1400, height: 900 }),
        }),
      );
      expect(assetEditorFloatSize({ width: 1920, height: 1080 }).width).toBeGreaterThanOrEqual(720);
      expect(assetEditorFloatSize({ width: 1920, height: 1080 }).width).toBe(1344);
      expect(assetEditorFloatSize({ width: 1920, height: 1080 }).height).toBe(756);
      expect(assetEditorFloatSize({ width: 1920, height: 1080 }).width).toBeLessThan(1920 - 96);
      // Leave horizontal drag room inside a narrow dock (avoids left/right anchor flip jank).
      expect(assetEditorFloatSize(
        { width: 1920, height: 1080 },
        1,
        { width: 802, height: 720 },
      ).width).toBe(802 - 96);
      const roomy = assetEditorFloatSize(
        { width: 1920, height: 1080 },
        1,
        { width: 1400, height: 900 },
      );
      expect(roomy.width).toBeLessThan(1400 - 96);
      expect(roomy.height).toBeLessThan(900 - 96);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('cascades a new Particle float when Materials / Textures are already floating', () => {
    vi.stubGlobal('innerWidth', 1920);
    vi.stubGlobal('innerHeight', 1080);
    try {
      const api = createMockApi(['viewport', 'materialEditor', 'textureEditor']);
      for (const id of ['materialEditor', 'textureEditor']) {
        api.getPanel(id).group = {
          api: { location: { type: 'floating' } },
        };
      }
      expect(countFloatingAssetEditors(api)).toBe(2);
      api.addFloatingGroup = vi.fn();
      api.width = 1400;
      api.height = 900;
      openParticleEditorPanel(api, { name: 'Warm Flame' });
      const size = assetEditorFloatSize({ width: 1920, height: 1080 }, 1, { width: 1400, height: 900 });
      expect(api.addFloatingGroup).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({
          position: undockedFloatPosition(size, { width: 1400, height: 900 }, 2 * ASSET_EDITOR_FLOAT_CASCADE_STEP),
        }),
      );
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('bringFloatingPanelToFront appends the float overlay and syncs z-index stack', () => {
    const parent = {
      children: [],
      get lastElementChild() {
        return this.children[this.children.length - 1] || null;
      },
      appendChild(node) {
        const i = this.children.indexOf(node);
        if (i >= 0) this.children.splice(i, 1);
        this.children.push(node);
        return node;
      },
    };
    const first = {
      className: 'dv-resize-container-with-titlebar',
      parentElement: parent,
      style: { zIndex: '' },
      setAttribute: vi.fn(),
      closest(sel) {
        return sel.includes('dv-resize-container') ? this : null;
      },
    };
    const second = {
      className: 'dv-resize-container-with-titlebar',
      parentElement: parent,
      style: { zIndex: '' },
      setAttribute: vi.fn(),
      closest(sel) {
        return sel.includes('dv-resize-container') ? this : null;
      },
    };
    parent.children.push(first, second);
    const buried = { group: { element: first } };
    const top = { group: { element: second } };
    expect(isFloatingPanelFrontmost(buried)).toBe(false);
    expect(isFloatingPanelFrontmost(top)).toBe(true);
    expect(bringFloatingPanelToFront(buried)).toBe(true);
    expect(parent.lastElementChild).toBe(first);
    expect(isFloatingPanelFrontmost(buried)).toBe(true);
    expect(first.style.zIndex).toContain('999');
    expect(second.style.zIndex).toContain('999');
  });

  it('opens a new Particle float with setActive so dockview raises z-index on first click', () => {
    vi.stubGlobal('innerWidth', 1920);
    vi.stubGlobal('innerHeight', 1080);
    try {
      const api = createMockApi(['viewport']);
      api.addFloatingGroup = vi.fn();
      const panel = openParticleEditorPanel(api, { name: 'Warm Flame' });
      expect(panel.api.setActive).toHaveBeenCalled();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('refits squashed Material / Texture / Particle floats after a layout restore', () => {
    vi.stubGlobal('innerWidth', 1920);
    vi.stubGlobal('innerHeight', 1080);
    try {
      const api = createMockApi(['viewport', 'materialEditor', 'textureEditor', 'particleEditor']);
      for (const id of ['materialEditor', 'textureEditor', 'particleEditor']) {
        const panel = api.getPanel(id);
        panel.group = {
          api: {
            location: { type: 'floating' },
            width: 300,
            height: 200,
            setSize: vi.fn(),
          },
        };
      }
      fitOpenAssetEditorWindows(api, 1);
      for (const id of ['materialEditor', 'textureEditor', 'particleEditor']) {
        expect(api.getPanel(id).group.api.setSize).toHaveBeenCalledWith(
          expect.objectContaining({
            width: expect.any(Number),
            height: expect.any(Number),
          }),
        );
        const size = api.getPanel(id).group.api.setSize.mock.calls[0][0];
        expect(size.width).toBeGreaterThanOrEqual(ASSET_EDITOR_MIN_SIZE.width);
        expect(size.height).toBeGreaterThanOrEqual(ASSET_EDITOR_MIN_SIZE.height);
      }
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('floats a torn-off tab on edge drop (does not undock the viewport)', () => {
    const api = createMockApi(['viewport', 'details']);
    api.element = { getBoundingClientRect: () => ({ left: 0, top: 0 }) };
    api.addFloatingGroup = vi.fn();
    const details = api.getPanel('details');
    details.api.width = 400;
    details.api.height = 300;

    const prevented = { current: false };
    const edgeEvent = {
      kind: 'edge',
      getData: () => ({ panelId: 'details', groupId: 'g1', viewId: 'v' }),
      nativeEvent: { clientX: 120, clientY: 80 },
      preventDefault: () => { prevented.current = true; },
    };
    expect(floatPanelFromDrop(api, edgeEvent)).toBe(true);
    expect(prevented.current).toBe(true);
    expect(api.addFloatingGroup).toHaveBeenCalledWith(
      details,
      expect.objectContaining({ width: 400, height: 300, inDragMode: false }),
    );

    const viewportEvent = {
      kind: 'edge',
      getData: () => ({ panelId: 'viewport', groupId: 'g0', viewId: 'v' }),
      nativeEvent: { clientX: 10, clientY: 10 },
      preventDefault: vi.fn(),
    };
    expect(floatPanelFromDrop(api, viewportEvent)).toBe(false);
    expect(viewportEvent.preventDefault).not.toHaveBeenCalled();
  });

  it('hides drop overlays once a tab drag can undock', () => {
    const drag = { panelId: 'details', startX: 10, startY: 10, settled: false, floated: false };
    // Short drag: still allow tab-strip reorder overlays.
    expect(shouldSuppressOverlayDuringTabDrag(drag, 'tab', 20, 10)).toBe(false);
    expect(shouldSuppressOverlayDuringTabDrag(drag, 'header_space', 20, 10)).toBe(false);
    // Short drag: suppress content/edge blue boxes.
    expect(shouldSuppressOverlayDuringTabDrag(drag, 'content', 20, 10)).toBe(true);
    expect(shouldSuppressOverlayDuringTabDrag(drag, 'edge', 20, 10)).toBe(true);
    // Past undock threshold: suppress everything (including tab strip).
    const farX = 10 + TAB_TEAR_OFF_MIN_DIST_PX + 1;
    expect(shouldSuppressOverlayDuringTabDrag(drag, 'tab', farX, 10)).toBe(true);
    expect(shouldSuppressOverlayDuringTabDrag(drag, 'content', farX, 10)).toBe(true);
    expect(shouldSuppressOverlayDuringTabDrag({ ...drag, settled: true }, 'content', farX, 10)).toBe(false);
  });

  it('floats when a tab is dragged off (~40px), not when it barely moves', () => {
    const api = createMockApi(['viewport', 'details']);
    api.element = { getBoundingClientRect: () => ({ left: 0, top: 0 }) };
    api.addFloatingGroup = vi.fn();
    const details = api.getPanel('details');
    details.group = { api: { location: { type: 'grid' } } };

    const drag = { panelId: 'details', startX: 10, startY: 10, settled: false };
    expect(finishTabTearOff(api, drag, 10, 10)).toBe(false); // no movement
    expect(finishTabTearOff(api, drag, 30, 10)).toBe(false); // under threshold
    expect(finishTabTearOff(api, { ...drag, settled: true }, 200, 200)).toBe(false);
    expect(finishTabTearOff(api, drag, 60, 10)).toBe(true);
    expect(api.addFloatingGroup).toHaveBeenCalled();

    api.addFloatingGroup.mockClear();
    expect(floatPanelAt(api, details, 80, 40)).toBe(true);
    expect(api.addFloatingGroup).toHaveBeenCalledWith(
      details,
      expect.objectContaining({ inDragMode: false, width: expect.any(Number), height: expect.any(Number) }),
    );
    expect(floatPanelAt(api, api.getPanel('viewport'), 50, 50)).toBe(false);
    expect(() => clearDockPanelDragTransfer()).not.toThrow();
  });

  it('patches addFloatingGroup so Shift/native floats are never 300×300 inDragMode', () => {
    const api = createMockApi(['details']);
    const spy = vi.fn();
    api.addFloatingGroup = spy;
    const details = api.getPanel('details');
    details.api.width = 200;
    details.api.height = 150;
    patchDockFloatingGroupApi(api);
    api.addFloatingGroup(details, { x: 10, y: 10, inDragMode: true });
    expect(spy).toHaveBeenCalledWith(
      details,
      expect.objectContaining({
        width: MIN_FLOAT_WIDTH,
        height: MIN_FLOAT_HEIGHT,
        inDragMode: false,
      }),
    );
  });

  it('caps an undocked window that would fill the dock', () => {
    const api = createMockApi(['details']);
    const spy = vi.fn();
    api.addFloatingGroup = spy;
    api.width = 1400;
    api.height = 900;
    const details = api.getPanel('details');
    details.api.width = 1360;
    details.api.height = 860;
    patchDockFloatingGroupApi(api);
    api.addFloatingGroup(details, { width: 1360, height: 860 });
    const [, opts] = spy.mock.calls[0];
    expect(opts.width).toBeLessThan(1400 - 96);
    expect(opts.height).toBeLessThan(900 - 96);
    expect(opts.width).toBeGreaterThanOrEqual(MIN_FLOAT_WIDTH);
    expect(opts.height).toBeGreaterThanOrEqual(MIN_FLOAT_HEIGHT);
  });
});

describe('layout prefs v2 persistence', () => {
  beforeEach(() => {
    const store = new Map();
    vi.stubGlobal('localStorage', {
      getItem: (key) => (store.has(key) ? store.get(key) : null),
      setItem: (key, value) => { store.set(key, String(value)); },
      removeItem: (key) => { store.delete(key); },
      clear: () => { store.clear(); },
    });
  });

  it('round-trips dockLayout through save/load', () => {
    const dockLayout = {
      grid: { root: { type: 'leaf' }, height: 600, width: 900, orientation: 'HORIZONTAL' },
      panels: {
        [DOCK_PANELS.viewport.id]: {
          id: DOCK_PANELS.viewport.id,
          contentComponent: 'viewport',
        },
      },
    };
    saveLayoutPrefs({
      ...DEFAULT_LAYOUT,
      dockLayout,
      uiScale: 125,
    });
    const loaded = loadLayoutPrefs();
    expect(loaded.uiScale).toBe(125);
    expect(loaded.dockLayout.panels.viewport.contentComponent).toBe('viewport');
    expect(localStorage.getItem(LAYOUT_STORAGE.v2)).toBeTruthy();
  });

  it('migrates v1 prefs and clears fixed-size fields into a null dockLayout', () => {
    localStorage.setItem(LAYOUT_STORAGE.v1, JSON.stringify({
      workspace: 'level',
      outlinerWidth: 260,
      detailsWidth: 320,
      contentHeight: 200,
      outlinerVisible: false,
      detailsVisible: true,
      contentVisible: true,
      uiScale: 115,
      contentFolder: 'Meshes',
      contentViewMode: 'list',
    }));
    const loaded = loadLayoutPrefs();
    expect(loaded.uiScale).toBe(115);
    expect(loaded.outlinerVisible).toBe(false);
    expect(loaded.contentFolder).toBe('Meshes');
    expect(loaded.dockLayout).toBeNull();
    expect(loaded.outlinerWidth).toBeUndefined();
    expect(localStorage.getItem(LAYOUT_STORAGE.v2)).toBeTruthy();
  });

  it('reset-shaped clamp restores defaults when dockLayout is invalid type', () => {
    const next = clampLayout({
      ...DEFAULT_LAYOUT,
      dockLayout: 'nope',
      workspace: 'not-a-real-workspace',
    });
    expect(next.dockLayout).toBeNull();
    expect(next.workspace).toBe('level');
  });
});
