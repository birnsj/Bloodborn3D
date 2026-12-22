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
import { getCanvasEditorState, useCanvasEditor } from './canvasStore.js';

/**
 * Canvas work board (full workspace): Project Art thumbs on the left, infinite mindmap in the
 * center. Boards save as `canvas` assets under Project Content/Canvases/ (Save / Save As, or flush on leave).
 * Image Editor opens in this workspace’s tool dock so both can sit side by side.
 */
export function CanvasWorkspace() {
  const { registry, refreshRegistry } = useAssetBrowser();
  const { prompt } = useEditorDialogs();
  const { dirty, ui } = useCanvasEditor();
  const booted = useRef(false);
  const refreshRef = useRef(refreshRegistry);

  useEffect(() => {
    refreshRef.current = refreshRegistry;
  }, [refreshRegistry]);

  useEffect(() => {
    // Flush pending edits when leaving the workspace.
    return () => {
      if (getCanvasEditorState().dirty) {
        void saveCanvas({ refreshRegistry: refreshRef.current });
      }
    };
  }, []);

  useEffect(() => {
    if (booted.current) return undefined;
    booted.current = true;
    ensureDefaultCanvas({ registry, refreshRegistry }).catch((err) => {
      console.warn('[canvas] ensureDefaultCanvas', err);
    });
    return undefined;
  }, [registry, refreshRegistry]);

  return (
    <div className="bb-workspace bb-workspace--canvas">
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
