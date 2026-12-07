import {
  SequenceError,
  clipEnd,
  findClip,
} from '../../core/videoSequence.js';
import {
  addClip,
  addMarker,
  deleteClips,
  extractRange,
  liftRange,
  retargetEmptySequence,
  rippleDeleteClips,
  setInOut,
  setTrackProps,
  splitAtFrame,
  splitClipAt,
} from '../../core/videoSequenceEdit.js';
import { buildClipFromSource, probeSource } from './sourceProbe.js';
import {
  clampZoom,
  getVideoEditorState,
  sequenceDoc,
  setMessage,
  setPlayhead,
  setVideoEditorUi,
} from './videoEditorStore.js';

/**
 * Editor commands shared by the toolbar buttons, the keyboard and the timeline gestures. Each
 * one goes through the sequence document so it is a single undo step.
 */

const state = () => getVideoEditorState();

/** Run an undoable edit; a rejected edit shows its reason in the status line. */
export function runEdit(label, fn) {
  const problem = sequenceDoc.tryApply(label, fn);
  setMessage(problem);
  return !problem;
}

export function undo() {
  sequenceDoc.undo();
  setMessage(null);
}

export function redo() {
  sequenceDoc.redo();
  setMessage(null);
}

/** Probe a project source and put it on the timeline (overwrite by default, or insert). */
export async function placeSource(entry, { trackId = null, startFrame = null, mode = 'overwrite' } = {}) {
  try {
    const info = await probeSource(entry);
    let seq = sequenceDoc.sequence;
    const empty = !seq.tracks.some((t) => t.clips.length);
    if (empty && info.exact && info.media === 'video' && info.fps) {
      sequenceDoc.apply('Match sequence to clip', (s) => retargetEmptySequence(s, info));
      seq = sequenceDoc.sequence;
    }
    const st = state();
    const target = trackId || (info.media === 'audio' ? st.targetAudioTrackId : st.targetVideoTrackId);
    const clip = buildClipFromSource(entry, info, {
      startFrame: startFrame ?? st.ui.playhead,
      fps: seq.fps,
    });
    const ok = runEdit(mode === 'insert' ? 'Insert clip' : 'Overwrite clip', (s) => addClip(s, target, clip, { mode }));
    if (ok) setVideoEditorUi({ selection: [clip.id] });
    return ok ? clip : null;
  } catch (err) {
    setMessage(err instanceof SequenceError ? err.message : `Could not add ${entry?.name || 'the clip'}: ${err.message}`);
    return null;
  }
}

export function setTargetTrack(trackId) {
  const track = sequenceDoc.sequence.tracks.find((t) => t.id === trackId);
  if (!track) return;
  setVideoEditorUi(track.kind === 'video' ? { targetVideoTrackId: trackId } : { targetAudioTrackId: trackId });
}

export function toggleTrackFlag(trackId, flag) {
  const track = sequenceDoc.sequence.tracks.find((t) => t.id === trackId);
  if (!track) return;
  runEdit(`Track ${flag}`, (s) => setTrackProps(s, trackId, { [flag]: !track[flag] }));
}

export function toggleSnap() {
  setVideoEditorUi({ snap: !state().ui.snap });
}

// ---- Playhead and playback -------------------------------------------------------------

export function stepFrames(n) {
  pause();
  setPlayhead(state().ui.playhead + n);
}

export function goToStart() {
  pause();
  setPlayhead(0);
}

export function goToEnd() {
  pause();
  setPlayhead(state().duration);
}

/** Jump to the previous / next cut (clip edge) on any track. */
export function goToEdit(direction) {
  const { seq, ui } = state();
  const points = new Set([0]);
  for (const track of seq.tracks) for (const c of track.clips) { points.add(c.startFrame); points.add(clipEnd(c)); }
  const sorted = [...points].sort((a, b) => a - b);
  const target = direction < 0
    ? [...sorted].reverse().find((p) => p < ui.playhead)
    : sorted.find((p) => p > ui.playhead);
  if (target != null) {
    pause();
    setPlayhead(target);
  }
}

export function play(shuttle = 1) {
  const { duration, ui } = state();
  if (shuttle > 0 && ui.playhead >= duration && duration > 0) setPlayhead(0);
  setVideoEditorUi({ playing: true, shuttle });
}

export function pause() {
  if (state().ui.playing || state().ui.shuttle) setVideoEditorUi({ playing: false, shuttle: 0 });
}

export function togglePlay() {
  if (state().ui.playing) pause();
  else play(1);
}

/** J / K / L: repeated presses speed up in that direction; K stops. */
export function shuttleKey(key) {
  const { ui } = state();
  if (key === 'k') {
    pause();
    return;
  }
  const dir = key === 'l' ? 1 : -1;
  const speeds = [1, 2, 4, 8];
  const current = ui.playing && Math.sign(ui.shuttle) === dir ? Math.abs(ui.shuttle) : 0;
  const next = speeds[Math.min(speeds.length - 1, current ? speeds.indexOf(current) + 1 : 0)];
  play(dir * next);
}

// ---- Editing commands ------------------------------------------------------------------

export function selectAll() {
  const ids = state().seq.tracks.flatMap((t) => t.clips.map((c) => c.id));
  setVideoEditorUi({ selection: ids });
}

export function deleteSelection({ ripple = false } = {}) {
  const { selection } = state();
  if (!selection.length) return;
  runEdit(ripple ? 'Ripple delete' : 'Delete', (s) => (ripple ? rippleDeleteClips(s, selection) : deleteClips(s, selection)));
  setVideoEditorUi({ selection: [] });
}

/** Add Edit: split the selected clips at the playhead, or everything under it when none selected. */
export function splitAtPlayhead() {
  const { seq, ui, selection } = state();
  const frame = ui.playhead;
  const under = selection.filter((id) => {
    const hit = findClip(seq, id);
    return hit && frame > hit.clip.startFrame && frame < clipEnd(hit.clip);
  });
  runEdit('Add edit', (s) => {
    if (!under.length) return splitAtFrame(s, frame);
    return under.reduce((acc, id) => splitClipAt(acc, id, frame), s);
  });
}

export function markIn() {
  const { ui } = state();
  runEdit('Mark in', (s) => setInOut(s, { markIn: ui.playhead }));
}

export function markOut() {
  const { ui } = state();
  runEdit('Mark out', (s) => setInOut(s, { markOut: ui.playhead }));
}

export function clearMarks() {
  runEdit('Clear in and out', (s) => setInOut(s, { markIn: null, markOut: null }));
}

export function addMarkerAtPlayhead() {
  runEdit('Add marker', (s) => addMarker(s, state().ui.playhead, ''));
}

/** Lift or Extract the In..Out range from the targeted tracks. */
export function liftOrExtract(kind) {
  const { seq, targetVideoTrackId, targetAudioTrackId } = state();
  if (seq.markIn == null || seq.markOut == null) {
    setMessage('Set an In and an Out point first (I and O).');
    return;
  }
  const targets = [targetVideoTrackId, targetAudioTrackId].filter(Boolean);
  runEdit(kind === 'extract' ? 'Extract' : 'Lift', (s) => (
    kind === 'extract'
      ? extractRange(s, s.markIn, s.markOut, targets)
      : liftRange(s, s.markIn, s.markOut, targets)
  ));
}

// ---- View ------------------------------------------------------------------------------

export function zoomBy(factor) {
  setVideoEditorUi({ pxPerFrame: clampZoom(state().ui.pxPerFrame * factor) });
}

export function zoomToFit(viewWidthPx) {
  const { duration } = state();
  const frames = Math.max(duration + 30, 90);
  setVideoEditorUi({ pxPerFrame: clampZoom((viewWidthPx - 24) / frames) });
}