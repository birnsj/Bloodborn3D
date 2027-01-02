import { useEffect, useRef } from 'react';
import { useAssetBrowser } from '../assets/AssetBrowserContext.jsx';
import { useEditorDialogs } from '../../ui/dialogs/EditorDialogContext.jsx';
import { CanvasArtRail } from './CanvasArtRail.jsx';
import { CanvasBoard } from './CanvasBoard.jsx';
import { CanvasToolbar } from './CanvasToolbar.jsx';
import {
  ensureDefaultCanvas,
  saveCanvas,
} from './canvasFiles.js';
import { canvasDoc, useCanvasEditor } from './canvasStore.js';
import { useAssetCloseGuard } from '../useAssetCloseGuard.js';
import { useEditorKeyScope } from '../useEditorKeyScope.js';

/**
 * Canvas work board (full workspace): Project Art thumbs on the left, infinite mindmap in the
 * center. Boards save as `canvas` assets under Project Content/Canvases/ (Save / Save As).
 * Leaving Whiteboard with unsaved changes asks first and does not write the canvas by itself.
 * Image Editor opens in this workspace’s tool dock so both can sit side by side.
 */
export function CanvasWorkspace() {
  const { registry, refreshRegistry } = useAssetBrowser();
  const { prompt } = useEditorDialogs();
  const { dirty, ui } = useCanvasEditor();
  const booted = useRef(false);
  const rootRef = useRef(null);
  // Delete on the board must not also delete the Level selection.
  useEditorKeyScope(rootRef);
  const refreshRef = useRef(refreshRegistry);

  useEffect(() => {
    refreshRef.current = refreshRegistry;
  }, [refreshRegistry]);

  useAssetCloseGuard('canvas', {
    label: 'Canvas',
    dirty,
    save: async () => {
      const asset = await saveCanvas({ refreshRegistry: refreshRef.current });
      if (!asset) throw new Error('Could not save the canvas');
      return asset;
    },
    // The board outlives this workspace, so Don't Save has to revert it.
    discard: () => canvasDoc.revert(),
    discardOnClose: true,
  });

  useEffect(() => {
    if (booted.current) return undefined;
    booted.current = true;
    ensureDefaultCanvas({ registry, refreshRegistry }).catch((err) => {
      console.warn('[canvas] ensureDefaultCanvas', err);
    });
    return undefined;
  }, [registry, refreshRegistry]);

  return (
    <div className="bb-workspace bb-workspace--canvas" ref={rootRef}>
      <CanvasToolbar registry={registry} refreshRegistry={refreshRegistry} prompt={prompt} />
      <div className="bb-canvas-body">
        <CanvasArtRail />
        <CanvasBoard />
      </div>
      <span className="bb-canvas-dirty-flag" hidden aria-hidden>{dirty ? '1' : '0'}</span>
      <span className="bb-canvas-asset" hidden aria-hidden>{ui.canvasAssetId || ''}</span>
    </div>
  );
}
