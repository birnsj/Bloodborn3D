/**
 * What a left click on an Asset Viewer tile does (kept out of AssetViewer.jsx so it stays small).
 *
 * A plain click opens the asset in its editor. Shift, Ctrl/Cmd or Alt keep the selection gestures
 * (range, toggle, remove), so selecting several assets without opening any still works.
 */
import { imageSourceFromAsset } from '../imageEdit/imageEditLaunch.js';

/** True when the click is a selection gesture (Shift range, Ctrl/Cmd toggle, Alt remove). */
export function isSelectionClick(event) {
  return Boolean(event && (event.shiftKey || event.ctrlKey || event.metaKey || event.altKey));
}

/**
 * Which editor a plain click opens:
 * - `image`: the Edit Image window (a texture the browser can decode as a picture),
 * - `video`: the Video Editor (the clip goes on the timeline at the playhead),
 * - `preview`: everything else, handled by the viewer's own open rules (timeline → Video Editor,
 *   level → open it, skybox → Skybox workspace, material → Material Editor, texture the browser
 *   cannot decode → Texture Editor, the rest → the preview window).
 */
export function assetEditorFor(asset) {
  const kind = asset?.kind || asset?.type;
  if (kind === 'texture' && imageSourceFromAsset(asset)) return 'image';
  if (kind === 'video') return 'video';
  return 'preview';
}
