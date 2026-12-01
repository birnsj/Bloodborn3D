// @vitest-environment jsdom
import { describe, expect, it, beforeEach } from 'vitest';
import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import {
  loadTreeCollapseState,
  saveTreeCollapseState,
  usePersistedCollapseSet,
} from '../ui/usePersistedCollapseSet.js';

describe('tree collapse persistence', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('round-trips collapsed ids and allCollapsed latch', () => {
    saveTreeCollapseState('contentBrowser', new Set(['Textures', 'Meshes/Props']), true);
    const loaded = loadTreeCollapseState('contentBrowser');
    expect([...loaded.collapsed].sort()).toEqual(['Meshes/Props', 'Textures']);
    expect(loaded.allCollapsed).toBe(true);
  });

  it('usePersistedCollapseSet restores after remount (workspace switch)', () => {
    let api;
    function Probe() {
      api = usePersistedCollapseSet('outliner');
      return null;
    }

    const host = document.createElement('div');
    document.body.appendChild(host);
    let root = createRoot(host);
    act(() => {
      root.render(createElement(Probe));
    });
    act(() => {
      api.setCollapsed(new Set(['cat_a', 'actor_1']));
      api.setAllCollapsed(true);
    });
    act(() => {
      root.unmount();
    });

    root = createRoot(host);
    act(() => {
      root.render(createElement(Probe));
    });
    expect([...api.collapsed].sort()).toEqual(['actor_1', 'cat_a']);
    expect(api.allCollapsed).toBe(true);
    act(() => {
      root.unmount();
    });
    host.remove();
  });
});
