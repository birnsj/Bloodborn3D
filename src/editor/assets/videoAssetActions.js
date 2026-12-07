/**
 * Content Browser right-click items for video and timeline assets. Kept out of AssetViewer.jsx so
 * that file does not grow; the viewer only spreads these into its menu.
 */
import { sendVideoAssetToEdit } from '../openart/openArtEditVideoAsset.js';

export const EDIT_VIDEO_LABEL = 'Edit Video';
export const OPEN_IN_VIDEO_EDITOR_LABEL = 'Open in Video Editor';

/**
 * Menu items for one asset. Videos get Edit Video (the AI Assets trim strip) and Open in Video
 * Editor; saved timelines get Open in Video Editor. `openInEditor(asset)` is supplied by the viewer.
 */
export function videoAssetMenuItems(asset, { notify, send = sendVideoAssetToEdit, openInEditor = null } = {}) {
  const kind = asset?.kind || asset?.type;
  const items = [];
  if (kind === 'video') {
    items.push({
      id: 'edit-video',
      label: EDIT_VIDEO_LABEL,
      onSelect: async () => {
        try {
          await send(asset);
        } catch (err) {
          notify?.(err?.message || 'Could not send the video to edit', { dialog: true });
        }
      },
    });
  }
  if ((kind === 'video' || kind === 'timeline') && openInEditor) {
    items.push({
      id: 'open-in-video-editor',
      label: OPEN_IN_VIDEO_EDITOR_LABEL,
      onSelect: async () => {
        try {
          await openInEditor(asset);
        } catch (err) {
          notify?.(err?.message || 'Could not open the Video Editor', { dialog: true });
        }
      },
    });
  }
  return items;
}
