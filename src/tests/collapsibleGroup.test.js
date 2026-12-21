// @vitest-environment jsdom
import { describe, expect, it, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createElement, act } from 'react';
import { createRoot } from 'react-dom/client';
import {
  Collapsible,
  CollapsibleGroup,
  CollapsibleGroupToolbar,
} from '../ui/Collapsible.jsx';

const SRC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function collapseToggleButton(container) {
  return [...container.querySelectorAll('button')].find((b) => (
    b.textContent === 'Collapse All' || b.textContent === 'Expand All'
  ));
}

describe('CollapsibleGroup', () => {
  let container;
  let root;

  beforeEach(() => {
    localStorage.clear();
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => {
      root.unmount();
    });
    container.remove();
    localStorage.clear();
  });

  it('collapses and expands all mounted sections via a flipping button', () => {
    act(() => {
      root.render(
        createElement(
          CollapsibleGroup,
          { storagePrefixes: ['test.'] },
          createElement(Collapsible, { title: 'A', storageKey: 'test.a', defaultOpen: true }, 'body-a'),
          createElement(Collapsible, { title: 'B', storageKey: 'test.b', defaultOpen: true }, 'body-b'),
        ),
      );
    });

    expect(container.textContent).toContain('body-a');
    expect(container.textContent).toContain('body-b');

    const toggle = collapseToggleButton(container);
    expect(toggle.textContent).toBe('Collapse All');
    act(() => {
      toggle.click();
    });

    expect(container.textContent).not.toContain('body-a');
    expect(container.textContent).not.toContain('body-b');
    expect(localStorage.getItem('bloodbound.ui.collapse.test.a')).toBe('0');
    expect(localStorage.getItem('bloodbound.ui.collapse.test.b')).toBe('0');
    expect(toggle.textContent).toBe('Expand All');

    act(() => {
      toggle.click();
    });

    expect(container.textContent).toContain('body-a');
    expect(container.textContent).toContain('body-b');
    expect(localStorage.getItem('bloodbound.ui.collapse.test.a')).toBe('1');
    expect(toggle.textContent).toBe('Collapse All');
  });

  it('Expand All opens only root sections; nested stay collapsed', () => {
    act(() => {
      root.render(
        createElement(
          CollapsibleGroup,
          { storagePrefixes: ['test.'] },
          createElement(
            Collapsible,
            { title: 'Parent', storageKey: 'test.parent', defaultOpen: true },
            'root-body',
            createElement(
              Collapsible,
              { title: 'Child', storageKey: 'test.child', defaultOpen: true },
              'nested-body',
            ),
          ),
          createElement(Collapsible, { title: 'Sibling', storageKey: 'test.sib', defaultOpen: true }, 'sib-body'),
        ),
      );
    });

    expect(container.textContent).toContain('nested-body');

    const toggle = collapseToggleButton(container);
    act(() => { toggle.click(); });
    expect(container.textContent).not.toContain('root-body');
    expect(toggle.textContent).toBe('Expand All');

    act(() => { toggle.click(); });

    expect(container.textContent).toContain('root-body');
    expect(container.textContent).toContain('sib-body');
    expect(container.textContent).not.toContain('nested-body');
    expect(localStorage.getItem('bloodbound.ui.collapse.test.parent')).toBe('1');
    expect(localStorage.getItem('bloodbound.ui.collapse.test.sib')).toBe('1');
    expect(localStorage.getItem('bloodbound.ui.collapse.test.child')).toBe('0');
  });

  it('updates unmounted nested storage keys via prefixes', () => {
    localStorage.setItem('bloodbound.ui.collapse.test.nested.child', '1');
    act(() => {
      root.render(
        createElement(
          CollapsibleGroup,
          { storagePrefixes: ['test.'] },
          createElement(Collapsible, { title: 'Parent', storageKey: 'test.parent', defaultOpen: false }, 'hidden'),
        ),
      );
    });

    const toggle = collapseToggleButton(container);
    act(() => {
      toggle.click();
    });

    expect(localStorage.getItem('bloodbound.ui.collapse.test.nested.child')).toBe('0');
  });

  it('supports a header toolbar without inline controls', () => {
    act(() => {
      root.render(
        createElement(
          CollapsibleGroup,
          { showControls: false, storagePrefixes: ['test.'] },
          createElement(CollapsibleGroupToolbar),
          createElement(Collapsible, { title: 'A', storageKey: 'test.a', defaultOpen: true }, 'body-a'),
        ),
      );
    });

    expect(container.textContent).toContain('body-a');
    const toggle = collapseToggleButton(container);
    expect(toggle).toBeTruthy();
    act(() => {
      toggle.click();
    });
    expect(container.textContent).not.toContain('body-a');
    expect(toggle.textContent).toBe('Expand All');
  });

  it('forceOpen overrides display and a header click does not change the stored state', () => {
    act(() => {
      root.render(
        createElement(
          Collapsible,
          { title: 'A', storageKey: 'test.forced', defaultOpen: false, forceOpen: true },
          'body-a',
        ),
      );
    });
    expect(container.textContent).toContain('body-a');
    const head = container.querySelector('.bb-collapse__head');
    expect(head.getAttribute('data-bb-help')).toBe('test.forced');
    act(() => { head.click(); });
    expect(container.textContent).toContain('body-a');
    expect(localStorage.getItem('bloodbound.ui.collapse.test.forced')).toBe(null);

    // Search cleared: the section returns to its own (still closed) state, not a flipped one.
    act(() => {
      root.render(
        createElement(
          Collapsible,
          { title: 'A', storageKey: 'test.forced', defaultOpen: false, forceOpen: null },
          'body-a',
        ),
      );
    });
    expect(container.textContent).not.toContain('body-a');
    act(() => { head.click(); });
    expect(container.textContent).toContain('body-a');
    expect(localStorage.getItem('bloodbound.ui.collapse.test.forced')).toBe('1');
  });

  it('flips Collapse All to Expand All (editor-wide pattern)', () => {
    act(() => {
      root.render(
        createElement(
          CollapsibleGroup,
          { showControls: false, storagePrefixes: ['test.'] },
          createElement(CollapsibleGroupToolbar, { mode: 'collapse' }),
          createElement(Collapsible, { title: 'A', storageKey: 'test.a', defaultOpen: true }, 'body-a'),
        ),
      );
    });

    const buttons = [...container.querySelectorAll('button')].filter((b) => (
      b.textContent === 'Collapse All' || b.textContent === 'Expand All'
    ));
    expect(buttons).toHaveLength(1);
    expect(buttons[0].textContent).toBe('Collapse All');

    act(() => { buttons[0].click(); });
    expect(container.textContent).not.toContain('body-a');
    expect(buttons[0].textContent).toBe('Expand All');

    act(() => { buttons[0].click(); });
    expect(container.textContent).toContain('body-a');
    expect(buttons[0].textContent).toBe('Collapse All');
  });
});

describe('DetailsPanelShell collapse control', () => {
  it('places a Collapse All ghost button (World Settings is its own dock tab)', () => {
    const shell = fs.readFileSync(
      path.join(SRC, 'editor/layout/DetailsPanelShell.jsx'),
      'utf8',
    );
    expect(shell).toContain('bb-details__collapse-bar');
    expect(shell).toContain('mode="collapse"');
    expect(shell).toContain("helpProps('details.collapseAll')");
    expect(shell).not.toContain('expandHelpProps');
    expect(shell).not.toContain('World Settings');
    expect(shell).not.toContain("setTab('world')");
  });
});

describe('tree panes flip Collapse All', () => {
  it('Content Browser / Outliner flip to Expand All', () => {
    const content = fs.readFileSync(path.join(SRC, 'editor/layout/ContentBrowser.jsx'), 'utf8');
    const outliner = fs.readFileSync(path.join(SRC, 'editor/layout/SceneOutliner.jsx'), 'utf8');
    for (const src of [content, outliner]) {
      expect(src).toContain("allCollapsed ? 'Expand All' : 'Collapse All'");
    }
  });
});
