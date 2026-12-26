import { useEffect, useRef } from 'react';
import { useLayout } from '../layout/LayoutContext.jsx';
import { closePanelByKey } from '../layout/dockLayout.js';
import { useImageEdit } from './imageEditStore.js';
import { useOpenImageEditor } from './useOpenImageEditor.js';

/**
 * Mounted once in the editor shell; renders nothing. Every Edit Image entry point (right-click,
 * click on a texture, Project Art, OpenArt, Edit…) only sets the picture in the store; this opens
 * the Image Editor window for it (Level dock or the current workspace tool dock) and removes the
 * window when the editor closes itself (after Apply to Result or the paid upscale hand-off).
 */
export function ImageEditLauncher() {
  const { openedAt, closedAt } = useImageEdit();
  const { dockApiRef, toolDockApiRef, persistDockLayout } = useLayout();
  const openImageEditor = useOpenImageEditor();
  const handled = useRef({ opened: 0, closed: 0 });

  useEffect(() => {
    if (!openedAt || openedAt === handled.current.opened) return;
    handled.current.opened = openedAt;
    openImageEditor();
  }, [openedAt, openImageEditor]);

  useEffect(() => {
    if (!closedAt || closedAt === handled.current.closed) return;
    handled.current.closed = closedAt;
    const levelApi = dockApiRef?.current;
    const toolApi = toolDockApiRef?.current;
    if (levelApi) {
      void Promise.resolve(closePanelByKey(levelApi, 'imageEditor')).then((ok) => {
        if (ok !== false) persistDockLayout?.();
      });
    }
    if (toolApi) void closePanelByKey(toolApi, 'imageEditor');
  }, [closedAt, dockApiRef, toolDockApiRef, persistDockLayout]);

  return null;
}
