import { sequenceDuration } from '../../core/videoSequence.js';
import { setSequenceProps } from '../../core/videoSequenceEdit.js';
import {
  cancelTimelineRenderJob,
  fetchTimelineRenderJob,
  loadTimelineAsset,
  saveTimelineToProject,
  startTimelineRenderJob,
} from '../../io/videoToolsClient.js';
import { registerSaveAllModule } from '../saveAllRegistry.js';
import { pause, runEdit } from './videoEditorActions.js';
import {
  getVideoEditorState,
  resetVideoEditorUi,
  sequenceDoc,
  setMessage,
  setVideoEditorUi,
} from './videoEditorStore.js';

/**
 * Save, open and export for the Video Editor. A sequence is saved as a `timeline` asset
 * (engine-neutral JSON); Export renders an mp4 into Videos/ with the dev machine's ffmpeg.
 */

const POLL_MS = 700;
let pollTimer = null;

const stateNow = () => getVideoEditorState();

/** Unsaved changes would be lost by New/Open: ask first. */
export function confirmDiscard() {
  if (!stateNow().dirty) return true;
  return window.confirm('This sequence has unsaved changes. Discard them?');
}

/** Fresh UI state for a different sequence, but an export that is still running keeps reporting. */
function resetUiForNewSequence(patch = {}) {
  const { renderJob } = stateNow().ui;
  resetVideoEditorUi();
  setVideoEditorUi({ renderJob, ...patch });
}

export function newSequence() {
  if (!confirmDiscard()) return false;
  pause();
  sequenceDoc.reset();
  resetUiForNewSequence();
  return true;
}

/** Save to the project: updates the open timeline asset, or creates a new one. */
export async function saveSequence({ refreshRegistry } = {}) {
  const { seq, ui } = stateNow();
  try {
    const result = await saveTimelineToProject({ assetId: ui.timelineAssetId, sequence: seq });
    sequenceDoc.markSaved();
    setVideoEditorUi({ timelineAssetId: result.asset.id, message: null });
    await refreshRegistry?.();
    return result.asset;
  } catch (err) {
    setMessage(`Could not save the sequence: ${err.message}`);
    return null;
  }
}

registerSaveAllModule({
  id: 'videoEditor',
  label: 'Movie Works sequence',
  isDirty: () => sequenceDoc.dirty,
  save: async () => {
    if (!(await saveSequence())) throw new Error('not saved');
  },
});

/**
 * Save as a new timeline asset under `name`. The rename is an undoable edit; the timeline it was
 * opened from keeps its last saved version.
 */
export async function saveSequenceAs({ name, refreshRegistry } = {}) {
  const trimmed = String(name || '').trim();
  if (!trimmed) return null;
  if (trimmed !== stateNow().seq.name && !runEdit('Rename sequence', (s) => setSequenceProps(s, { name: trimmed }))) {
    return null;
  }
  try {
    const result = await saveTimelineToProject({ assetId: null, sequence: stateNow().seq });
    sequenceDoc.markSaved();
    setVideoEditorUi({ timelineAssetId: result.asset.id, message: null });
    await refreshRegistry?.();
    return result.asset;
  } catch (err) {
    setMessage(`Could not save the sequence: ${err.message}`);
    return null;
  }
}

/** Open a saved timeline asset by id. */
export async function openSequence(assetId, { force = false } = {}) {
  if (!force && !confirmDiscard()) return false;
  try {
    const result = await loadTimelineAsset(assetId);
    pause();
    sequenceDoc.load(result.sequence);
    resetUiForNewSequence({ timelineAssetId: result.asset.id });
    return true;
  } catch (err) {
    setMessage(`Could not open the timeline: ${err.message}`);
    return false;
  }
}

function stopPolling() {
  if (pollTimer) clearInterval(pollTimer);
  pollTimer = null;
}

/** Render the current sequence to an mp4 in Videos/. Progress shows in `ui.renderJob`. */
export async function exportSequence({ refreshRegistry } = {}) {
  const { seq, ui } = stateNow();
  if (ui.renderJob?.state === 'running') return false;
  if (sequenceDuration(seq) < 1) {
    setMessage('Add a clip to the timeline before exporting.');
    return false;
  }
  try {
    const { job } = await startTimelineRenderJob(seq);
    setVideoEditorUi({ renderJob: job, message: null });
  } catch (err) {
    setMessage(err.code === 'FFMPEG_MISSING'
      ? `Export needs ffmpeg on this computer: ${err.message}`
      : `Could not start the export: ${err.message}`);
    return false;
  }
  stopPolling();
  pollTimer = setInterval(async () => {
    const current = stateNow().ui.renderJob;
    if (!current) return stopPolling();
    try {
      const { job } = await fetchTimelineRenderJob(current.id);
      setVideoEditorUi({ renderJob: job });
      if (job.state === 'running') return undefined;
      stopPolling();
      if (job.state === 'done') {
        await refreshRegistry?.();
        setMessage(`Rendered "${job.asset?.name || 'sequence'}" into Videos/.`);
      } else if (job.state === 'error') {
        setMessage(`Export failed: ${job.error}`);
      }
    } catch (err) {
      stopPolling();
      setVideoEditorUi({ renderJob: null });
      setMessage(`Lost contact with the export: ${err.message}`);
    }
    return undefined;
  }, POLL_MS);
  return true;
}

export async function cancelExport() {
  const job = stateNow().ui.renderJob;
  if (!job || job.state !== 'running') return;
  try {
    const result = await cancelTimelineRenderJob(job.id);
    setVideoEditorUi({ renderJob: result.job });
  } catch (err) {
    setMessage(`Could not cancel the export: ${err.message}`);
  }
}

export function dismissExport() {
  setVideoEditorUi({ renderJob: null });
}
