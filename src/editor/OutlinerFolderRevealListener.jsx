import { useEffect } from 'react';
import { useLayout } from './layout/LayoutContext.jsx';
import { REVEAL_OUTLINER_FOLDER_EVENT } from './revealOutlinerFolder.js';

/**
 * Navigate to Folder can come from the viewport menu while the Outliner is closed.
 * Open the Level workspace and the Outliner panel; the Outliner itself expands and selects.
 */
export function OutlinerFolderRevealListener() {
  const { layout, setWorkspace, ensurePanel } = useLayout();

  useEffect(() => {
    const onReveal = async () => {
      if (layout.workspace !== 'level') await setWorkspace('level');
      ensurePanel?.('outliner');
    };
    window.addEventListener(REVEAL_OUTLINER_FOLDER_EVENT, onReveal);
    return () => window.removeEventListener(REVEAL_OUTLINER_FOLDER_EVENT, onReveal);
  }, [layout.workspace, setWorkspace, ensurePanel]);

  return null;
}
