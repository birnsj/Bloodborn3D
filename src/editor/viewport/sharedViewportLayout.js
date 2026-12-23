/**
 * One pane layout for every 3D display. Camera poses stay on each display's
 * own prefs. Sky Works can still open as one pane for that session without
 * rewriting the shared layout.
 */
import { useEffect } from 'react';
import {
  loadViewportPrefs,
  normalizeLayoutMode,
} from './viewportPrefs.js';

export const SHARED_VIEWPORT_LAYOUT_KEY = 'bloodbound.editor.viewportLayout.v1';
export const SHARED_VIEWPORT_LAYOUT_EVENT = 'bb:shared-viewport-layout';

/** Same reset the layout chips apply. */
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

function readStoredMode() {
  try {
    const raw = localStorage.getItem(SHARED_VIEWPORT_LAYOUT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    const mode = typeof parsed === 'string' ? parsed : parsed?.layoutMode;
    return mode ? normalizeLayoutMode(mode) : null;
  } catch {
    return null;
  }
}

/** Shared mode, seeding from the Level viewport the first time. */
export function readSharedViewportLayoutMode() {
  const stored = readStoredMode();
  if (stored) return stored;
  const seeded = normalizeLayoutMode(loadViewportPrefs().layoutMode);
  try {
    localStorage.setItem(SHARED_VIEWPORT_LAYOUT_KEY, JSON.stringify({ layoutMode: seeded }));
  } catch {
    // Private mode / quota: live displays still follow the in-memory event.
  }
  return seeded;
}

export function publishSharedViewportLayoutMode(layoutMode) {
  const mode = normalizeLayoutMode(layoutMode);
  try {
    localStorage.setItem(SHARED_VIEWPORT_LAYOUT_KEY, JSON.stringify({ layoutMode: mode }));
  } catch {
    // Keep the live broadcast even when storage is unavailable.
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(SHARED_VIEWPORT_LAYOUT_EVENT, { detail: mode }));
  }
  return mode;
}

export function prefsWithSharedLayout(prefs) {
  if (!prefs) return prefs;
  const mode = readSharedViewportLayoutMode();
  if (prefs.layoutMode === mode) return prefs;
  return withViewportLayoutMode(prefs, mode);
}

/** Apply a shared layout change to one live display. */
export function useSharedViewportLayout(setPrefs) {
  useEffect(() => {
    const onShared = (event) => {
      if (typeof event?.detail !== 'string') return;
      setPrefs((prev) => (prev ? withViewportLayoutMode(prev, event.detail) : prev));
    };
    window.addEventListener(SHARED_VIEWPORT_LAYOUT_EVENT, onShared);
    return () => window.removeEventListener(SHARED_VIEWPORT_LAYOUT_EVENT, onShared);
  }, [setPrefs]);
}
