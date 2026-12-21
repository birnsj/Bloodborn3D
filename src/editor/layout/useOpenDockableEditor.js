import { useCallback } from 'react';
import { useLayout } from './LayoutContext.jsx';
import { openFloatingEditorByKey } from './dockLayout.js';
import { requestPanelOpen } from './panelOpenRequest.js';
import { viewScaleFactor } from './viewScale.js';
import { useEditorSettings } from '../EditorSettingsContext.jsx';
import {
  dockablePanelForWorkspace,
  isDockHostWorkspace,
  isToolDockWorkspace,
} from './workspaceToolDock.js';
import { getLiveToolDockApi } from './liveToolDockApi.js';

const VISIBLE_KEY = {
  charactersEditor: 'charactersEditorVisible',
  animationEditor: 'animationEditorVisible',
  videoEditor: 'videoEditorVisible',
};

/**
 * Opens Avatars / Motion Shop / Movie Works as a floating dockable window
 * over the current fullscreen shell (Level, Project Art, AI Assets, Whiteboard).
 * Placeholders bounce to Level, then the window opens there.
 */
export function useOpenDockableEditor(workspaceId) {
  const panelKey = dockablePanelForWorkspace(workspaceId);
  const {
    layout, patch, dockApiRef, toolDockApiRef, persistDockLayout, setWorkspace,
  } = useLayout();
  const { settings } = useEditorSettings();
  const openAlreadyTabbed = settings.openAlreadyTabbed === true;

  return useCallback(() => {
    if (!panelKey) return;
    const opts = {
      scale: viewScaleFactor(layout.uiScale),
      openAlreadyTabbed,
    };
    const visibleKey = VISIBLE_KEY[panelKey];
    if (layout.workspace === 'level') {
      const api = dockApiRef?.current;
      if (api) {
        openFloatingEditorByKey(api, panelKey, opts);
        persistDockLayout?.();
        return;
      }
    } else if (isToolDockWorkspace(layout.workspace)) {
      const api = toolDockApiRef?.current || getLiveToolDockApi();
      if (api) {
        openFloatingEditorByKey(api, panelKey, opts);
        if (visibleKey) patch?.({ [visibleKey]: true });
        return;
      }
      requestPanelOpen({ panel: panelKey });
      if (visibleKey) patch?.({ [visibleKey]: true });
      return;
    }
    requestPanelOpen({ panel: panelKey });
    if (!isDockHostWorkspace(layout.workspace)) {
      void setWorkspace('level');
    }
  }, [
    panelKey, layout.workspace, layout.uiScale, patch, dockApiRef, toolDockApiRef,
    persistDockLayout, setWorkspace, openAlreadyTabbed,
  ]);
}
