/**
 * Browser client for the local-dev video edit API (`/api/videotools`).
 * Edits run on the dev machine's ffmpeg; nothing is sent off the machine.
 */

async function videoToolsFetch(action, { method = 'GET', body = null, query = {} } = {}) {
  const qs = new URLSearchParams({ action, ...query });
  const res = await fetch(`/api/videotools?${qs}`, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || `Video tools API ${res.status}`);
    err.code = data.code || `HTTP_${res.status}`;
    err.status = res.status;
    throw err;
  }
  return data;
}

/** ffmpeg install / version check. Never throws on a missing ffmpeg: read `ok`. */
export function fetchVideoToolsStatus({ refresh = false } = {}) {
  return videoToolsFetch('status', { query: refresh ? { refresh: '1' } : {} });
}

export function probeStagingVideo(stagingId) {
  return videoToolsFetch('probe', { query: { stagingId } });
}

/** ffprobe a project Videos/ clip or Sounds/ asset: { ok, probe: { durationSec, width, height, fps, hasAudio } }. */
export function probeProjectAsset(assetId, kind = 'video') {
  return videoToolsFetch('probe-asset', { query: { assetId, kind } });
}

/** op: trim | speed | mute | replace-audio | concat */
export function applyVideoEdit({ stagingId, op, params = {} }) {
  return videoToolsFetch('edit', { method: 'POST', body: { stagingId, op, params } });
}

export function revertVideoEdits(stagingId) {
  return videoToolsFetch('revert', { method: 'POST', body: { stagingId } });
}

/** Copy a Videos/ asset into staging so the edit tools can work on it (the asset is untouched). */
export function stageAssetVideo(assetId) {
  return videoToolsFetch('stage-asset', { method: 'POST', body: { assetId } });
}

/** Load a saved Video Editor sequence: { ok, asset, sequence }. */
export function loadTimelineAsset(assetId) {
  return videoToolsFetch('timeline', { query: { assetId } });
}

/** Save a sequence as a timeline asset (new when `assetId` is null): { ok, asset }. */
export function saveTimelineToProject({ assetId = null, sequence }) {
  return videoToolsFetch('save-timeline', { method: 'POST', body: { assetId, sequence } });
}

/** Start rendering a sequence to an mp4 in Videos/: { ok, job }. */
export function startTimelineRenderJob(sequence) {
  return videoToolsFetch('render-timeline', { method: 'POST', body: { sequence } });
}

export function fetchTimelineRenderJob(jobId) {
  return videoToolsFetch('render-status', { query: { jobId } });
}

export function cancelTimelineRenderJob(jobId) {
  return videoToolsFetch('render-cancel', { method: 'POST', body: { jobId } });
}

/** Save a still frame as an OpenArt reference image (`ref_*` staging id). */
export function extractVideoFrame({ stagingId, atSec = 0, last = false }) {
  return videoToolsFetch('extract-frame', { method: 'POST', body: { stagingId, atSec, last } });
}
