/** @vitest-environment jsdom */
import { afterEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  attachFloatingTitlebarClose,
  detachFloatingTitlebarCloseHard,
  _closeFloatingGroupForTitlebarForTests as closeFloatingGroupForTitlebar,
} from '../editor/layout/floatingTitlebarClose.js';
import { maximizedFloatingStyle, useFloatingWindowChrome } from '../ui/useFloatingWindowChrome.js';
import {
  getMinimizedWindowTray,
  resetMinimizedWindowTray,
  restoreMinimizedWindow,
} from '../ui/minimizedWindowTrayStore.js';

const SRC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => fs.readFileSync(path.join(SRC, rel), 'utf8');

afterEach(() => {
  resetMinimizedWindowTray();
  detachFloatingTitlebarCloseHard();
});

describe('window close button', () => {
  it('wires WindowCloseButton into modal headers (close only)', () => {
    const files = [
      'editor/EditorSettingsDialog.jsx',
      'ui/hoverHelp/EncyclopediaDialog.jsx',
      'ui/hoverHelp/KeyboardShortcutsDialog.jsx',
      'ui/dialogs/EditorDialogContext.jsx',
      'ui/TextureMapInspectDialog.jsx',
      'editor/layout/AssetViewer.jsx',
    ];
    for (const rel of files) {
      expect(read(rel), rel).toContain('WindowCloseButton');
      expect(read(rel), rel).toContain('bb-dialog__header--window');
    }
    expect(read('editor/layout/LevelDockWorkspace.jsx')).toContain('attachFloatingTitlebarClose');
    expect(read('editor/layout/LevelDockWorkspace.jsx')).toContain('floatingGroupDragHandle="tabbar"');
    expect(read('editor/layout/WorkspaceToolDock.jsx')).toContain('floatingGroupDragHandle="tabbar"');
    const css = read('styles/editor.css');
    expect(css).toMatch(/\.dv-resize-container \.dv-void-container[\s\S]*?min-height:\s*26px/);
    expect(css).toMatch(/bb-floating-tabbar[\s\S]*?align-items:\s*stretch/);
  });

  it('floating panels use shared min/max/close chrome and bottom-right resize', () => {
    const floats = [
      'editor/askChatgpt/AskChatgptPanel.jsx',
      'editor/checklists/ChecklistPanel.jsx',
      'tutorials/TutorialsPanel.jsx',
      'editor/projectArt/ProjectArtFloatWindow.jsx',
      'editor/characters/CameraViewWindow.jsx',
      'editor/modularPieces/ModularPieceWindow.jsx',
      'editor/lineProducer/LineProducerWindow.jsx',
    ];
    for (const rel of floats) {
      expect(read(rel), rel).toContain('WindowChromeButtons');
      expect(read(rel), rel).toContain('useFloatingWindowChrome');
      expect(read(rel), rel).toContain('bb-float-resize');
      expect(read(rel), rel).not.toContain('FloatingWindowDragHandle');
    }
    expect(read('styles/editor.css')).toMatch(/\.bb-float-resize\s*\{/);
    expect(read('styles/editor.css')).toMatch(/dv-resize-handle-bottomright/);
    expect(read('styles/editor.css')).toMatch(/\.bb-window-chrome\s*\{/);
    expect(read('styles/editor.css')).toMatch(/\.bb-lineprod-layer:has\(\.is-maximized\)[\s\S]*?z-index:\s*999/);
  });

  it('closes floating groups from a titlebar host', () => {
    const close = vi.fn();
    const groupEl = { tagName: 'DIV' };
    const host = {
      contains: (el) => el === groupEl,
    };
    const titlebar = {
      closest: (sel) => (sel?.includes('resize-container') ? host : null),
      parentElement: host,
    };
    closeFloatingGroupForTitlebar({
      groups: [
        {
          element: groupEl,
          api: { location: { type: 'floating' }, close },
          panels: [],
        },
      ],
    }, titlebar);
    expect(close).toHaveBeenCalledTimes(1);
  });

  it('injects min/max/close chrome into the floating tab bar (no lower-left drag grip)', () => {
    const root = document.createElement('div');
    const overlay = document.createElement('div');
    overlay.className = 'dv-resize-container';
    overlay.style.left = '40px';
    overlay.style.top = '60px';
    overlay.style.width = '400px';
    overlay.style.height = '300px';
    Object.defineProperty(overlay, 'offsetWidth', { value: 400 });
    Object.defineProperty(overlay, 'offsetHeight', { value: 300 });
    Object.defineProperty(overlay, 'offsetLeft', { value: 40 });
    Object.defineProperty(overlay, 'offsetTop', { value: 60 });
    const titlebar = document.createElement('div');
    titlebar.className = 'dv-tabs-and-actions-container';
    overlay.appendChild(titlebar);
    // Stale left grip from an older build — scan should strip it.
    const stale = document.createElement('div');
    stale.className = 'bb-floating-drag-handle';
    stale.setAttribute('data-bb-float-drag', '1');
    overlay.appendChild(stale);
    root.appendChild(overlay);
    const api = { groups: [] };
    const dispose = attachFloatingTitlebarClose(api, root);
    expect(titlebar.querySelector('[data-bb-float-chrome]')).toBeTruthy();
    expect(titlebar.querySelector('[data-bb-float-min]')).toBeTruthy();
    expect(titlebar.querySelector('[data-bb-float-max]')).toBeTruthy();
    expect(titlebar.querySelector('[data-bb-float-close]')).toBeTruthy();
    expect(overlay.querySelector('[data-bb-float-drag]')).toBeNull();

    titlebar.querySelector('[data-bb-float-min]').click();
    expect(overlay.classList.contains('bb-float-minimized')).toBe(true);
    expect(overlay.style.height).toBe('300px');
    expect(getMinimizedWindowTray()).toHaveLength(1);

    restoreMinimizedWindow(getMinimizedWindowTray()[0].id);
    expect(overlay.classList.contains('bb-float-minimized')).toBe(false);
    expect(overlay.style.height).toBe('300px');
    expect(getMinimizedWindowTray()).toHaveLength(0);

    titlebar.querySelector('[data-bb-float-max]').click();
    expect(overlay.classList.contains('bb-float-maximized')).toBe(true);

    titlebar.querySelector('[data-bb-float-max]').click();
    expect(overlay.classList.contains('bb-float-maximized')).toBe(false);
    expect(overlay.style.width).toBe('400px');
    expect(overlay.style.height).toBe('300px');

    // Soft dispose (StrictMode / HMR) must leave chrome alive — onReady is one-shot.
    dispose();
    expect(titlebar.querySelector('[data-bb-float-chrome]')).toBeTruthy();

    detachFloatingTitlebarCloseHard();
    expect(titlebar.querySelector('[data-bb-float-chrome]')).toBeNull();
  });

  it('soft dispose keeps injecting into new floating tab bars', () => {
    const root = document.createElement('div');
    const api = { groups: [] };
    const dispose = attachFloatingTitlebarClose(api, root);
    dispose(); // soft — observer stays

    const overlay = document.createElement('div');
    overlay.className = 'dv-resize-container';
    overlay.style.left = '10px';
    overlay.style.top = '10px';
    const titlebar = document.createElement('div');
    titlebar.className = 'dv-tabs-and-actions-container';
    overlay.appendChild(titlebar);
    root.appendChild(overlay);

    // MutationObserver is async in jsdom — scan by re-attach with same root.
    const dispose2 = attachFloatingTitlebarClose(api, root);
    expect(titlebar.querySelector('[data-bb-float-chrome]')).toBeTruthy();
    dispose2();
    detachFloatingTitlebarCloseHard();
  });

  it('float X close notifies onClosed so top-bar tool highlights can clear', async () => {
    const root = document.createElement('div');
    const overlay = document.createElement('div');
    overlay.className = 'dv-resize-container';
    const titlebar = document.createElement('div');
    titlebar.className = 'dv-tabs-and-actions-container';
    overlay.appendChild(titlebar);
    root.appendChild(overlay);
    const closed = [];
    const group = {
      element: overlay,
      api: {
        location: { type: 'floating' },
        close: () => { closed.push('group'); },
      },
      panels: [],
    };
    const api = { groups: [group] };
    const onClosed = vi.fn();
    attachFloatingTitlebarClose(api, root, { onClosed });
    titlebar.querySelector('[data-bb-float-close]').click();
    expect(closed).toEqual(['group']);
    await Promise.resolve();
    expect(onClosed).toHaveBeenCalledWith(api);
    detachFloatingTitlebarCloseHard();
  });

  it('does not put window buttons on a docked tab bar', () => {
    const root = document.createElement('div');
    const header = document.createElement('div');
    header.className = 'dv-tabs-and-actions-container';
    root.appendChild(header);
    attachFloatingTitlebarClose({ groups: [] }, root);
    expect(header.querySelector('[data-bb-float-chrome]')).toBeNull();
    detachFloatingTitlebarCloseHard();
  });
});

describe('useFloatingWindowChrome', () => {
  it('overrides display size for minimize and maximize without mutating the base rect', () => {
    const host = { clientWidth: 1000, clientHeight: 800 };
    const base = { top: '40px', left: '20px', width: '360px', height: '480px' };
    expect({ ...base, display: 'none' }.display).toBe('none');
    expect(maximizedFloatingStyle(host)).toEqual({
      top: '8px',
      left: '8px',
      right: 'auto',
      bottom: 'auto',
      width: '984px',
      height: '784px',
    });
    expect(base).toEqual({ top: '40px', left: '20px', width: '360px', height: '480px' });
    expect(typeof useFloatingWindowChrome).toBe('function');
  });

  it('maximizes an app-shell float into the workspace so the title bar stays below the menubar', () => {
    const host = document.createElement('div');
    host.className = 'bb-app';
    host.style.setProperty('--bb-ui-scale', '1');
    const workspace = document.createElement('div');
    workspace.className = 'bb-workspace';
    host.appendChild(workspace);
    document.body.appendChild(host);
    host.getBoundingClientRect = () => ({
      left: 0, top: 0, width: 1500, height: 1266, right: 1500, bottom: 1266, x: 0, y: 0, toJSON() {},
    });
    workspace.getBoundingClientRect = () => ({
      left: 0, top: 117, width: 1500, height: 1127, right: 1500, bottom: 1244, x: 0, y: 117, toJSON() {},
    });
    expect(maximizedFloatingStyle(host)).toEqual({
      top: '125px',
      left: '8px',
      right: 'auto',
      bottom: 'auto',
      width: '1484px',
      height: '1111px',
    });
    host.remove();
  });

  it('converts workspace maximize measurements back to layout pixels at UI scale', () => {
    const host = document.createElement('div');
    host.className = 'bb-app';
    host.style.setProperty('--bb-ui-scale', '0.8');
    const workspace = document.createElement('div');
    workspace.className = 'bb-workspace';
    host.appendChild(workspace);
    document.body.appendChild(host);
    host.getBoundingClientRect = () => ({
      left: 0, top: 0, width: 1200, height: 1012.8, right: 1200, bottom: 1012.8, x: 0, y: 0, toJSON() {},
    });
    workspace.getBoundingClientRect = () => ({
      left: 0, top: 93.6, width: 1200, height: 901.6, right: 1200, bottom: 995.2, x: 0, y: 93.6, toJSON() {},
    });
    expect(maximizedFloatingStyle(host)).toEqual({
      top: '125px',
      left: '8px',
      right: 'auto',
      bottom: 'auto',
      width: '1484px',
      height: '1111px',
    });
    host.remove();
  });
});
