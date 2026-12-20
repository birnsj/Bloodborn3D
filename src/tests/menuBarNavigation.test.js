// @vitest-environment jsdom
/**
 * Menu bar navigation: dropdowns draw above the workspace bar, a submenu row stays open
 * when clicked after hover, and View → Viewport Layout reaches the sky-scene viewport.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { act, createElement as h, useState } from 'react';
import { createRoot } from 'react-dom/client';
import {
  requestScopedViewportLayoutMode,
  scopedViewportLayoutMode,
  useScopedViewportLayoutMode,
  withViewportLayoutMode,
} from '../editor/viewport/scopedViewportLayout.js';
import { LEVEL_VIEWPORT_SCOPE, SKY_SCENE_VIEWPORT_SCOPE } from '../editor/viewport/viewportScope.js';
import { clampViewportPrefs, saveViewportPrefs } from '../editor/viewport/viewportPrefs.js';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const srcRoot = join(import.meta.dirname, '..');
const read = (rel) => readFileSync(join(srcRoot, rel), 'utf8');

function zIndexOf(css, selector) {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const block = css.match(new RegExp(`^${escaped} \\{([^}]*)\\}`, 'm'));
  const z = block?.[1].match(/z-index:\s*(\d+)/);
  return z ? Number(z[1]) : null;
}

describe('menu bar stacking', () => {
  it('menu dropdowns sit above the workspace bar', () => {
    const css = read('styles/editor.css');
    const menubar = zIndexOf(css, '.bb-menubar');
    const workspaceNav = zIndexOf(css, '.bb-workspace-nav');
    expect(menubar).not.toBeNull();
    expect(workspaceNav).not.toBeNull();
    expect(menubar).toBeGreaterThan(workspaceNav);
  });

  it('clicking a hovered submenu row keeps it open', () => {
    const menu = read('editor/layout/AppMenuBar.jsx');
    const sub = menu.slice(menu.indexOf('function SubMenu'), menu.indexOf('function Item'));
    expect(sub).toContain('onMouseEnter={() => setOpen(true)}');
    expect(sub).toContain('onClick={() => setOpen(true)}');
    expect(sub).not.toContain('setOpen((v) => !v)');
  });
});

describe('View → Viewport Layout in a sky scene', () => {
  let container;
  let root;
  afterEach(() => {
    act(() => { root?.unmount(); });
    container?.remove();
    root = null;
    container = null;
    localStorage.clear();
  });

  function mountProbe(scope) {
    const seen = { prefs: null };
    function Probe() {
      const [prefs, setPrefs] = useState(() => clampViewportPrefs({ layoutMode: 'single' }));
      seen.prefs = prefs;
      useScopedViewportLayoutMode(scope, setPrefs);
      return null;
    }
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    act(() => { root.render(h(Probe)); });
    return seen;
  }

  it('the sky-scene viewport takes the menu layout', () => {
    const seen = mountProbe(SKY_SCENE_VIEWPORT_SCOPE);
    act(() => { requestScopedViewportLayoutMode('quad'); });
    expect(seen.prefs.layoutMode).toBe('quad');
    expect(seen.prefs.splitX).toBe(0.5);
    expect(seen.prefs.maximizedPaneId).toBeNull();
  });

  it('the Level viewport ignores the sky-scene request', () => {
    const seen = mountProbe(LEVEL_VIEWPORT_SCOPE);
    act(() => { requestScopedViewportLayoutMode('quad'); });
    expect(seen.prefs.layoutMode).toBe('single');
  });

  it('the menu check reads the sky-scene viewport prefs', () => {
    saveViewportPrefs(clampViewportPrefs({ layoutMode: 'triple' }), SKY_SCENE_VIEWPORT_SCOPE.storageKey);
    expect(scopedViewportLayoutMode(SKY_SCENE_VIEWPORT_SCOPE.storageKey)).toBe('triple');
  });

  it('a layout change re-centers splits and clears maximize', () => {
    const next = withViewportLayoutMode({ layoutMode: 'single', splitX: 0.2, maximizedPaneId: 'pane-1' }, 'dual-h');
    expect(next).toMatchObject({ layoutMode: 'dual-h', splitX: 0.5, splitY: 0.5, splitY2: 0.5, maximizedPaneId: null });
  });
});
