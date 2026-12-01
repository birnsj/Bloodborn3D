import {
  applyPlayCanvasFrame,
  fitPlayWindowInShell,
} from '../play/playWindowPresets.js';
import { buildViewportPanes } from './viewportRuntimeBridge.js';

/**
 * Size the WebGL view to the shell (edit multi-pane or Play letterbox window).
 * @returns {{ width: number, height: number, playFrame: object|null }}
 */
export function applyViewportShellSize({
  runtime,
  canvas,
  shellWidth,
  shellHeight,
  uiScale,
  mode,
  editorSettings = {},
  viewportPrefs = null,
}) {
  const width = Math.max(1, Math.round(Number(shellWidth) || 1));
  const height = Math.max(1, Math.round(Number(shellHeight) || 1));
  const playing = mode === 'play' || runtime?.mode === 'play';

  if (playing) {
    const playFrame = fitPlayWindowInShell(width, height, editorSettings);
    applyPlayCanvasFrame(canvas, playFrame);
    runtime.setSize(playFrame.width, playFrame.height, { uiScale });
    runtime.setViewportPanes(null);
    return { width, height, playFrame };
  }

  applyPlayCanvasFrame(canvas, null);
  runtime.setSize(width, height, { uiScale });
  if (viewportPrefs && runtime.sceneView) {
    runtime.setViewportPanes(
      buildViewportPanes(viewportPrefs, width, height, runtime.sceneView),
    );
  }
  return { width, height, playFrame: null };
}
