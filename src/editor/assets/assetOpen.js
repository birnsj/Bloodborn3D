/**
 * What Asset Viewer tile clicks do (kept out of AssetViewer.jsx so it stays small).
 *
 * Single click selects / highlights (Details + assign). Double-click opens the asset in its editor.
 * Shift, Ctrl/Cmd or Alt keep multi-select gestures (range, toggle, remove).
 */
import { imageSourceFromAsset } from '../imageEdit/imageEditLaunch.js';
import { isSkeletalMeshAsset } from '../characters/skeletalMeshAssets.js';

/** True when the click is a multi-select gesture (Shift range, Ctrl/Cmd toggle, Alt remove). */
export function isSelectionClick(event) {
  return Boolean(event && (event.shiftKey || event.ctrlKey || event.metaKey || event.altKey));
}

/**
 * Which editor a double-click opens:
 * - `image`: the Edit Image window (a texture the browser can decode as a picture),
 * - `video`: the Video Editor (the clip goes on the timeline at the playhead),
 * - `characters`: a skeletal mesh opens Avatars (not the mesh preview overlay),
 * - `preview`: everything else, handled by the viewer's own open rules (timeline → Video Editor,
 *   level → open it, skybox → Skybox Editor, material → Material Editor, texture the browser
 *   cannot decode → Texture Editor, the rest → the preview window).
 */
export function assetEditorFor(asset) {
  const kind = asset?.kind || asset?.type;
  if (kind === 'texture' && imageSourceFromAsset(asset)) return 'image';
  if (kind === 'video') return 'video';
  if (kind === 'mesh' && isSkeletalMeshAsset({ ...asset, kind: 'mesh' })) return 'characters';
  return 'preview';
}
