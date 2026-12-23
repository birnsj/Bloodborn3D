/**
 * Menu bar navigation: dropdowns draw above the workspace bar, a submenu row stays open
 * when clicked after hover, and a layout change resets the pane splits.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { withViewportLayoutMode } from '../editor/viewport/sharedViewportLayout.js';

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

describe('View -> Viewport Layout', () => {
  it('a layout change re-centers splits and clears maximize', () => {
    const next = withViewportLayoutMode({ layoutMode: 'single', splitX: 0.2, maximizedPaneId: 'pane-1' }, 'dual-h');
    expect(next).toMatchObject({ layoutMode: 'dual-h', splitX: 0.5, splitY: 0.5, splitY2: 0.5, maximizedPaneId: null });
  });
});
