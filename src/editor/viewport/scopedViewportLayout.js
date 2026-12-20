import { useEffect } from 'react';
import { loadViewportPrefs } from './viewportPrefs.js';

/**
 * View → Viewport Layout while a nested (isolated) viewport is showing, such as the sky scene.
 * The isolated viewport ignores the Level editor's session layout, so the menu talks to it here.
 */
export const SCOPED_VIEWPORT_LAYOUT_EVENT = 'bb:set-scoped-viewport-layout-mode';

export function requestScopedViewportLayoutMode(layoutMode) {
  window.dispatchEvent(new CustomEvent(SCOPED_VIEWPORT_LAYOUT_EVENT, { detail: layoutMode }));
}

export function scopedViewportLayoutMode(storageKey) {
  return loadViewportPrefs(storageKey).layoutMode;
}

/** Same reset the in-viewport layout buttons apply. */
export function withViewportLayoutMode(prefs, layoutMode) {
  return {
    ...prefs,
    layoutMode,
    splitX: 0.5,
    splitY: 0.5,
    splitY2: 0.5,
    maximizedPaneId: null,
    maximizeRestore: null,
  };
}

export function useScopedViewportLayoutMode(viewportScope, setViewportPrefs) {
  useEffect(() => {
    if (!viewportScope.isolated) return undefined;
    const onSet = (e) => {
      if (typeof e?.detail !== 'string') return;
      setViewportPrefs((prev) => withViewportLayoutMode(prev, e.detail));
    };
    window.addEventListener(SCOPED_VIEWPORT_LAYOUT_EVENT, onSet);
    return () => window.removeEventListener(SCOPED_VIEWPORT_LAYOUT_EVENT, onSet);
  }, [viewportScope, setViewportPrefs]);
}
