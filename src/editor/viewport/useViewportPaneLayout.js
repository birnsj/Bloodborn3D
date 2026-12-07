import { useCallback, useEffect } from 'react';
import { buildViewportPanes, syncActivePaneCamera } from './viewportRuntimeBridge.js';

// Rebinds the pane cameras / scissor panes when the layout changes and handles pane maximize. Moved
// verbatim out of Viewport.jsx.
export function useViewportPaneLayout({
  runtimeRef,
  mode,
  viewportPrefs,
  orbitRef,
  viewportPrefsRef,
  shellSizeRef,
  flyModeRef,
  editorSettingsRef,
  setViewportPrefs,
}) {
  // Rebind OrbitControls + scissor panes when layout / active pane / camera mode changes.
  // Play uses a single full-bleed FPS camera — clear multi-pane scissors.
  useEffect(() => {
    const runtime = runtimeRef.current;
    if (!runtime?.sceneView) return;
    if (mode === 'play') {
      runtime.setViewportPanes(null);
      return;
    }
    syncActivePaneCamera(runtime.sceneView, viewportPrefs, orbitRef.current, {
      flying: flyModeRef.current,
      settings: editorSettingsRef.current,
    });
    // configureOrbitForPane resets RMB — keep perspective RIGHT disabled (Ctrl+move orbits).
    if (orbitRef.current && !flyModeRef.current && mode === 'edit') {
      const pane = viewportPrefs.panes.find((p) => p.id === viewportPrefs.activePaneId);
      const camMode = pane?.cameraMode || 'perspective';
      if (camMode === 'perspective') {
        orbitRef.current.mouseButtons.RIGHT = -1;
      }
    }
    const { width, height } = shellSizeRef.current;
    runtime.setViewportPanes(
      buildViewportPanes(viewportPrefs, width, height, runtime.sceneView),
    );
  }, [runtimeRef, viewportPrefs, mode]);

  const togglePaneMaximize = useCallback(() => {
    const prefs = viewportPrefsRef.current;
    if (prefs.maximizedPaneId) {
      const restore = prefs.maximizeRestore || {};
      setViewportPrefs({
        ...prefs,
        maximizedPaneId: null,
        maximizeRestore: null,
        layoutMode: restore.layoutMode || prefs.layoutMode,
        splitX: restore.splitX ?? prefs.splitX,
        splitY: restore.splitY ?? prefs.splitY,
        splitY2: restore.splitY2 ?? prefs.splitY2,
      });
      return;
    }
    if (prefs.layoutMode === 'single') return;
    const paneId = prefs.activePaneId || prefs.panes[0]?.id;
    if (!paneId) return;
    setViewportPrefs({
      ...prefs,
      maximizedPaneId: paneId,
      maximizeRestore: {
        layoutMode: prefs.layoutMode,
        splitX: prefs.splitX,
        splitY: prefs.splitY,
        splitY2: prefs.splitY2,
      },
    });
  }, [setViewportPrefs]);

  useEffect(() => {
    const onToggle = () => togglePaneMaximize();
    window.addEventListener('bb:toggle-pane-maximize', onToggle);
    return () => window.removeEventListener('bb:toggle-pane-maximize', onToggle);
  }, [togglePaneMaximize]);
}
