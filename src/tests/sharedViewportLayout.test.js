// @vitest-environment jsdom
/**
 * Viewport layout is one shared choice across Level and preview displays.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { act, createElement as h, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { clampViewportPrefs, saveViewportPrefs } from '../editor/viewport/viewportPrefs.js';
import {
  prefsWithSharedLayout,
  publishSharedViewportLayoutMode,
  readSharedViewportLayoutMode,
  SHARED_VIEWPORT_LAYOUT_KEY,
  useSharedViewportLayout,
} from '../editor/viewport/sharedViewportLayout.js';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

describe('shared viewport layout', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    localStorage.clear();
  });

  it('seeds the shared layout from the Level viewport', () => {
    saveViewportPrefs(clampViewportPrefs({ layoutMode: 'quad' }));
    expect(readSharedViewportLayoutMode()).toBe('quad');
    expect(JSON.parse(localStorage.getItem(SHARED_VIEWPORT_LAYOUT_KEY)).layoutMode).toBe('quad');
  });

  it('applies the shared layout onto another display without dropping its cameras', () => {
    publishSharedViewportLayoutMode('dual-h');
    const preview = clampViewportPrefs({
      layoutMode: 'single',
      panes: [{ id: 'pane-0', cameraMode: 'top' }],
    });
    const next = prefsWithSharedLayout(preview);
    expect(next.layoutMode).toBe('dual-h');
    expect(next.panes[0].cameraMode).toBe('top');
    expect(next.splitX).toBe(0.5);
  });

  it('a published layout reaches a live display', () => {
    const seen = { prefs: null };
    function Probe() {
      const [prefs, setPrefs] = useState(() => clampViewportPrefs({ layoutMode: 'single' }));
      seen.prefs = prefs;
      useSharedViewportLayout(setPrefs);
      return null;
    }
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    act(() => { root.render(h(Probe)); });
    act(() => { publishSharedViewportLayoutMode('triple'); });
    expect(seen.prefs.layoutMode).toBe('triple');
    expect(seen.prefs.maximizedPaneId).toBeNull();
    act(() => { root.unmount(); });
    container.remove();
  });
});
