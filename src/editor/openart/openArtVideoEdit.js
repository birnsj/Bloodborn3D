/**
 * Local video edits on the OpenArt result (trim, speed, audio, join, frame grab).
 * Free and local: runs the dev machine's ffmpeg through `/api/videotools`, never OpenArt credits.
 */
import {
  applyVideoEdit,
  extractVideoFrame,
  revertVideoEdits,
} from '../../io/videoToolsClient.js';
import {
  getOpenArtUiState,
  openArtSetEditedStaging,
  openArtSetLocalBusy,
  openArtSetMode,
  openArtSetReference,
} from './openArtUiStore.js';

function requireStagingId() {
  const id = getOpenArtUiState().staging?.stagingId;
  if (!id) throw new Error('No staged video to edit');
  return id;
}

async function withLocalBusy(fn) {
  openArtSetLocalBusy(true);
  try {
    return await fn();
  } finally {
    openArtSetLocalBusy(false);
  }
}

/** op: trim | speed | mute | replace-audio | concat. Returns the new probe info. */
export function openArtApplyVideoEdit(op, params = {}) {
  const stagingId = requireStagingId();
  return withLocalBusy(async () => {
    const result = await applyVideoEdit({ stagingId, op, params });
    openArtSetEditedStaging(result.staging);
    return result;
  });
}

export function openArtRevertVideoEdits() {
  const stagingId = requireStagingId();
  return withLocalBusy(async () => {
    const result = await revertVideoEdits(stagingId);
    openArtSetEditedStaging(result.staging);
    return result;
  });
}

/**
 * Grab a frame and make it the image reference. Switches Text to video to Image to video so
 * the next Generate uses it; other modes keep their mode.
 */
export function openArtFrameAsReference({ atSec = 0, last = false } = {}) {
  const stagingId = requireStagingId();
  return withLocalBusy(async () => {
    const frame = await extractVideoFrame({ stagingId, atSec, last });
    openArtSetReference({
      fileName: frame.fileName,
      stagingPath: frame.absolutePath,
      stagingId: frame.stagingId,
    });
    const { mode } = getOpenArtUiState();
    if (mode === 'text2video') await openArtSetMode('image2video');
    return frame;
  });
}
