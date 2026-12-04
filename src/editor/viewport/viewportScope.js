import { createContext, useContext } from 'react';

/**
 * Where a viewport keeps its own state.
 *
 * The Level editor uses the default: the shared viewport prefs key, the session layout (through
 * LayoutContext) and the live `window.__bloodboundViewport` slot. A nested editor (the sky scene in
 * the Skybox workspace) sets `isolated`, so its pane layout and camera never reach the Level
 * editor's saved prefs, its session layout autosave, or the live slot that autosave reads.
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
