import { createContext, useContext } from 'react';

/**
 * Where a viewport keeps its own state.
 *
 * The Level editor uses the default: the shared viewport prefs key, the session layout (through
 * LayoutContext) and the live `window.__bloodboundViewport` slot. While a sky scene session is
 * active, ViewportDockPanel wraps the Level viewport with `isolated` so pane layout and camera
 * never overwrite the Level editor's saved prefs, session layout autosave, or live slot.
 */
export const LEVEL_VIEWPORT_SCOPE = Object.freeze({ isolated: false, storageKey: null });

export const SKY_SCENE_VIEWPORT_SCOPE = Object.freeze({
  isolated: true,
  storageKey: 'bloodbound.skyScene.viewport.v1',
});

const ViewportScopeContext = createContext(LEVEL_VIEWPORT_SCOPE);

export const ViewportScopeProvider = ViewportScopeContext.Provider;

export function useViewportScope() {
  return useContext(ViewportScopeContext);
}
