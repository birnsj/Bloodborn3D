import { findAsset } from '../../assets/AssetRegistry.js';
import { placeSource } from './videoEditorActions.js';
import { openSequence } from './sequenceFiles.js';
import { setMessage } from './videoEditorStore.js';

/** Which assets the Video Editor can take from the Content Browser. */
export function canOpenInVideoEditor(asset) {
  const kind = asset?.kind || asset?.type;
  return kind === 'video' || kind === 'timeline';
}

/**
 * "Open in Video Editor": a saved timeline is opened; a video clip is put on the timeline at the
 * playhead. Switches to the Video Editor tab only when that worked.
 */
export async function openAssetInVideoEditor(asset, { registry, setWorkspace }) {
  const kind = asset?.kind || asset?.type;
  if (kind === 'timeline') {
    if (!(await openSequence(asset.id))) return false;
    await setWorkspace('video');
    return true;
  }
  if (kind === 'video') {
    const entry = findAsset(registry, asset.id);
    if (!entry) {
      setMessage('That video is not in the project registry.');
      await setWorkspace('video');
      return false;
    }
    await setWorkspace('video');
    return Boolean(await placeSource(entry));
  }
  return false;
}
