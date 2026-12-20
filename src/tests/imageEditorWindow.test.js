import { beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  DOCK_PANELS, DOCK_PANEL_IDS, fitOpenImageEditorWindow, imageEditorFloatSize, openImageEditorPanel,
} from '../editor/layout/dockLayout.js';
import { closeImageEdit, getImageEditState, openImageEdit } from '../editor/imageEdit/imageEditStore.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const read = (rel) => fs.readFileSync(path.resolve(here, '..', rel), 'utf8');

/** A dockview stand-in with just what openImageEditorPanel touches. */
function mockApi(ids = ['viewport']) {
  const panels = new Map(ids.map((id) => [id, { id, api: { setActive: vi.fn() } }]));
  const api = {
    getPanel: (id) => panels.get(id),
    addPanel: vi.fn((opts) => {
      const panel = { id: opts.id, api: { setActive: vi.fn() } };
      panels.set(opts.id, panel);
      return panel;
    }),
    removePanel: vi.fn((panel) => {
      panels.delete(panel?.id);
    }),
    addFloatingGroup: vi.fn(),
  };
  return api;
}

describe('Image Editor window: dock panel', () => {
  it('is a registered dock panel', () => {
    expect(DOCK_PANELS.imageEditor).toMatchObject({ id: 'imageEditor', component: 'imageEditor', title: 'Image Works' });
    expect(DOCK_PANEL_IDS).toContain('imageEditor');
    expect((read('editor/layout/dockPanels.jsx') + read('editor/layout/dockviewComponents.js'))).toMatch(/imageEditor: ImageEditPanel/);
  });

  it('opens as a floating window big enough for the picture and its controls', () => {
    vi.stubGlobal('innerWidth', 1920);
    vi.stubGlobal('innerHeight', 1080);
    try {
      const api = mockApi();
      const panel = openImageEditorPanel(api);
      expect(panel.id).toBe('imageEditor');
      expect(api.addPanel).toHaveBeenCalledTimes(1);
      expect(api.addFloatingGroup).toHaveBeenCalledTimes(1);
      const [floated, options] = api.addFloatingGroup.mock.calls[0];
      expect(floated).toBe(panel);
      expect(options.width).toBeGreaterThanOrEqual(960);
      expect(options.height).toBeGreaterThanOrEqual(640);
      expect(options.width).toBeLessThan(1920);
      expect(options.height).toBeLessThan(1080);
      expect(options.inDragMode).toBe(false);
      expect(options.position).toEqual({ left: 24, top: 24 });
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('sizes from the browser window, not the dock, and stays inside sane limits', () => {
    expect(imageEditorFloatSize({ width: 1920, height: 1080 })).toEqual({ width: 1344, height: 756 });
    expect(imageEditorFloatSize({ width: 1280, height: 800 })).toEqual({ width: 896, height: 560 });
    expect(imageEditorFloatSize({ width: 770, height: 677 })).toEqual({ width: 720, height: 520 });
    expect(imageEditorFloatSize({ width: 300, height: 200 })).toEqual({ width: 720, height: 520 });
  });

  it('divides by the UI scale: the shell is drawn scaled, so a layout unit is scale screen pixels', () => {
    expect(imageEditorFloatSize({ width: 1920, height: 1080 }, 0.85)).toEqual({ width: 1400, height: 889 });
    expect(imageEditorFloatSize({ width: 770, height: 677 }, 0.85)).toEqual({ width: 720, height: 558 });
  });

  it('stays shorter than the dock so it can be dragged vertically (a window as tall as the dock cannot move)', () => {
    // Measured: a 636-unit window in a 626-unit dock could not move at all. Leave room to drag.
    const dock = { width: 768 / 0.85, height: 532 / 0.85 };
    const size = imageEditorFloatSize({ width: 770, height: 677 }, 0.85, dock);
    expect(size.height).toBeLessThanOrEqual(Math.round(dock.height) - 96);
    expect(size.height).toBeGreaterThanOrEqual(520);
    // A tall dock does not reduce the window below what the viewport allows.
    expect(imageEditorFloatSize({ width: 1920, height: 1080 }, 1, { width: 1800, height: 2000 }))
      .toEqual({ width: 1260, height: 960 });
    const roomy = imageEditorFloatSize({ width: 1920, height: 1080 }, 1, { width: 1400, height: 900 });
    expect(roomy.width).toBeLessThan(1400 - 96);
    expect(roomy.height).toBeLessThan(900 - 96);
  });

  it('a window restored from a saved layout is fitted to the dock too', () => {
    const api = mockApi(['viewport', 'imageEditor']);
    const existing = api.getPanel('imageEditor');
    const setSize = vi.fn();
    existing.group = { api: { location: { type: 'floating' }, width: 806, height: 636, setSize } };
    api.width = 903;
    api.height = 626;
    vi.stubGlobal('innerWidth', 770);
    vi.stubGlobal('innerHeight', 677);
    try {
      fitOpenImageEditorWindow(api, 0.85);
      // Width clamped to dock − drag room (903 − 96) so left/right anchoring does not flip.
      expect(setSize).toHaveBeenCalledWith(imageEditorFloatSize(
        { width: 770, height: 677 },
        0.85,
        { width: 903, height: 626 },
      ));
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('reads the dock size from dockview when opening (layout units, not the scaled pixels)', () => {
    const api = mockApi();
    api.width = 903;
    api.height = 626;
    vi.stubGlobal('innerWidth', 770);
    vi.stubGlobal('innerHeight', 677);
    try {
      openImageEditorPanel(api, { scale: 0.85 });
      const [, options] = api.addFloatingGroup.mock.calls[0];
      expect(options.height).toBeLessThanOrEqual(Math.round((532 / 0.85) - 96));
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('opens at that size even when the dock has not laid out yet (a tiny dock width)', () => {
    const api = mockApi();
    api.width = 340;
    api.height = 0;
    openImageEditorPanel(api);
    const [, options] = api.addFloatingGroup.mock.calls[0];
    expect(options.width).toBeGreaterThanOrEqual(720);
    expect(options.height).toBeGreaterThanOrEqual(520);
  });

  it('an already-floating window is only brought forward', () => {
    const api = mockApi(['viewport', 'imageEditor']);
    const existing = api.getPanel('imageEditor');
    existing.group = { api: { location: { type: 'floating' }, width: 900, height: 700, setSize: vi.fn() } };
    expect(openImageEditorPanel(api)).toBe(existing);
    expect(existing.api.setActive).toHaveBeenCalled();
    expect(api.addPanel).not.toHaveBeenCalled();
    expect(api.addFloatingGroup).not.toHaveBeenCalled();
  });

  it('floats a docked Image Editor on open when already-tabbed is off', () => {
    vi.stubGlobal('innerWidth', 1920);
    vi.stubGlobal('innerHeight', 1080);
    try {
      const api = mockApi(['viewport', 'imageEditor']);
      api.addFloatingGroup = vi.fn();
      const existing = api.getPanel('imageEditor');
      existing.group = { api: { location: { type: 'grid' } } };
      expect(openImageEditorPanel(api)).toBe(existing);
      expect(api.addFloatingGroup).toHaveBeenCalledTimes(1);
      expect(existing.api.setActive).toHaveBeenCalled();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('Open floating windows already tabbed opens beside the Viewport and does not float', () => {
    const api = mockApi();
    const panel = openImageEditorPanel(api, { openAlreadyTabbed: true });
    expect(panel.id).toBe('imageEditor');
    expect(api.addPanel).toHaveBeenCalledWith(expect.objectContaining({
      id: 'imageEditor',
      position: { referencePanel: 'viewport', direction: 'within' },
    }));
    expect(api.addFloatingGroup).not.toHaveBeenCalled();
  });

  it('Open floating windows already tabbed redocks a floating Image Editor on the next open', () => {
    const api = mockApi(['viewport', 'imageEditor']);
    const existing = api.getPanel('imageEditor');
    existing.group = { api: { location: { type: 'floating' }, width: 900, height: 700, setSize: vi.fn() } };
    const panel = openImageEditorPanel(api, { openAlreadyTabbed: true });
    expect(api.removePanel).toHaveBeenCalledWith(existing);
    expect(panel.id).toBe('imageEditor');
    expect(api.addPanel).toHaveBeenCalledTimes(1);
    expect(api.addFloatingGroup).not.toHaveBeenCalled();
  });

  it('a floating window restored squashed from the saved layout is grown back; a good size or docked is left alone', () => {
    const groupApi = (type, width, height) => ({ location: { type }, width, height, setSize: vi.fn() });
    vi.stubGlobal('innerWidth', 1920);
    vi.stubGlobal('innerHeight', 1080);
    try {
      const api = mockApi(['viewport', 'imageEditor']);
      const existing = api.getPanel('imageEditor');
      existing.group = { api: groupApi('floating', 306, 226) };
      openImageEditorPanel(api);
      expect(existing.group.api.setSize).toHaveBeenCalledWith({ width: 1344, height: 756 });

      existing.group = { api: groupApi('floating', 900, 700) };
      openImageEditorPanel(api);
      expect(existing.group.api.setSize).not.toHaveBeenCalled();

      // Saved while it was too tall for the dock: shrink it so it can be dragged again.
      api.width = 903;
      api.height = 626;
      existing.group = { api: groupApi('floating', 806, 636) };
      openImageEditorPanel(api, { scale: 0.85 });
      expect(existing.group.api.setSize).toHaveBeenCalledWith(imageEditorFloatSize(
        { width: 770, height: 677 },
        0.85,
        { width: 903, height: 626 },
      ));

      existing.group = { api: groupApi('grid', 200, 150) };
      openImageEditorPanel(api);
      expect(existing.group.api.setSize).not.toHaveBeenCalled();
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe('Image Editor window: store', () => {
  beforeEach(() => closeImageEdit());

  it('every open is a new session and a close is a separate signal', () => {
    openImageEdit({ url: '/a.png', name: 'a' });
    const first = getImageEditState().openedAt;
    openImageEdit({ url: '/a.png', name: 'a' });
    expect(getImageEditState().openedAt).toBeGreaterThan(first);
    const closedBefore = getImageEditState().closedAt;
    closeImageEdit();
    expect(getImageEditState().source).toBeNull();
    expect(getImageEditState().closedAt).toBeGreaterThan(closedBefore);
  });

  it('closing with nothing open does not signal', () => {
    const before = getImageEditState().closedAt;
    closeImageEdit();
    expect(getImageEditState().closedAt).toBe(before);
  });
});

describe('Image Editor window: wiring', () => {
  it('has a tool button in the top Tools cluster, after Textures, opened by the shared hook', () => {
    const nav = read('editor/layout/WorkspaceNav.jsx');
    expect(nav).toMatch(/useOpenImageEditor\(\)/);
    expect(nav).toContain('Open the Image Works window');
    expect(nav).toContain("toolButton('imageEditor', 'Image Works'");
    expect(nav.indexOf("toolButton('textureEditor'")).toBeLessThan(nav.indexOf("toolButton('imageEditor'"));
    // Tool chrome stays quiet: no hover card on the Image Editor control itself.
    const imageTool = nav.slice(
      nav.indexOf("toolButton('imageEditor'"),
      nav.indexOf("toolButton('particleEditor'"),
    );
    expect(imageTool).not.toMatch(/helpProps/);
  });

  it('the Level menu opens the Image Editor through the shared hook', () => {
    const menu = read('editor/layout/AppMenuBar.jsx');
    expect(menu).toContain('useOpenImageEditor');
    expect(menu).toContain('Open Image Works');
    expect(menu).toMatch(/openImageEditor\(\)/);
  });

  it('opens in the current workspace tool dock, or Level when needed', () => {
    const hook = read('editor/imageEdit/useOpenImageEditor.js');
    expect(hook).toContain("panel: 'imageEditor'");
    expect(hook).toContain('isToolDockWorkspace');
    expect(hook).toContain('toolDockApiRef');
    expect(hook).toMatch(/setWorkspace\('level'\)/);
    expect(hook).toMatch(/ensureImageEditSource/);
    expect(read('editor/layout/LevelDockWorkspace.jsx')).toContain("openRequest?.panel === 'imageEditor'");
    expect(read('editor/layout/WorkspaceToolDock.jsx')).toContain("panel === 'imageEditor'");
  });

  it('every way into Edit Image opens the window, through the one launcher in the shell', () => {
    expect(read('editor/layout/EditorShell.jsx')).toMatch(/<ImageEditLauncher \/>/);
    const launcher = read('editor/imageEdit/ImageEditLauncher.jsx');
    expect(launcher).toMatch(/openImageEditor\(\)/);
    expect(launcher).toMatch(/closePanelByKey\((?:api|levelApi|toolApi), 'imageEditor'\)/);
  });

  it('a saved empty window is dropped on restore, and Esc no longer closes it', () => {
    expect(read('editor/layout/LevelDockWorkspace.jsx')).toMatch(/getImageEditState\(\)\.source\) closePanelByKey\(api, 'imageEditor'\)/);
    const panel = read('editor/imageEdit/ImageEditPanel.jsx');
    expect(panel).not.toMatch(/createPortal|bb-dialog-backdrop|aria-modal/);
    expect(panel).toMatch(/Nothing to edit yet/);
  });

  it('dockview floating container fills the dock (its size is set from screen pixels, which the UI scale shrinks)', () => {
    // Without this a floating window bigger than ~85% of the dock could not be dragged at all.
    expect(read('styles/editor.css')).toMatch(/\.dockview-theme-bloodbound \.dv-floating-overlay-host \{\s*width: 100% !important;\s*height: 100% !important;/);
  });
});
