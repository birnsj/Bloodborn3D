import { useCallback } from 'react';
import { useLayout } from '../layout/LayoutContext.jsx';
import { openImageEditorPanel } from '../layout/dockLayout.js';
import { viewScaleFactor } from '../layout/viewScale.js';
import { requestPanelOpen } from '../layout/panelOpenRequest.js';

/**
 * Opens the Image Editor window (a floating dock panel) from anywhere. Mirrors
 * useOpenTextureEditor: from another workspace it switches to the Level Editor, whose dock
 * opens the window once it is ready.
 */
export function useOpenImageEditor() {
  const { layout, dockApiRef, persistDockLayout, setWorkspace } = useLayout();
  const scale = viewScaleFactor(layout.uiScale);

  return useCallback(() => {
    const api = dockApiRef?.current;
    if (api && layout.workspace === 'level') {
      openImageEditorPanel(api, { scale });
      persistDockLayout?.();
      return;
    }
    requestPanelOpen({ panel: 'imageEditor' });
    void setWorkspace('level');
  }, [layout.workspace, dockApiRef, persistDockLayout, setWorkspace, scale]);
}
