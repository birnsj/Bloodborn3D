import { useSyncExternalStore } from 'react';
import { findClip, sequenceDuration } from '../../core/videoSequence.js';
import { SequenceDocument } from './SequenceDocument.js';
import { registerUnsavedProbe } from '../persistence/unsavedWork.js';

/**
 * Video Editor session state. One module-level session so the sequence and the playhead survive
 * switching workspaces. The sequence (document data) and the UI state (tool, selection,
 * playhead, zoom) are kept apart: only the sequence is ever saved.
 */

export const TOOLS = Object.freeze([
  { id: 'select', label: 'Selection', key: 'V' },
  { id: 'trackForward', label: 'Track Select Forward', key: 'A' },
  { id: 'ripple', label: 'Ripple Edit', key: 'B' },
  { id: 'roll', label: 'Rolling Edit', key: 'N' },
  { id: 'razor', label: 'Razor', key: 'C' },
  { id: 'slip', label: 'Slip', key: 'Y' },
  { id: 'slide', label: 'Slide', key: 'U' },
  { id: 'hand', label: 'Hand', key: 'H' },
  { id: 'zoom', label: 'Zoom', key: 'Z' },
]);

export const ZOOM_MIN = 0.05;
export const ZOOM_MAX = 40;

const doc = new SequenceDocument();

const initialUi = () => ({
  tool: 'select',
  selection: [],
  playhead: 0,
  playing: false,
  /** Playback direction and speed: 1 forward, -1 reverse, 2/4/8 faster, 0 stopped. */
  shuttle: 0,
  pxPerFrame: 4,
  snap: true,
  targetVideoTrackId: null,
  targetAudioTrackId: null,
  selectedSourceId: null,
  message: null,
  /** Registry id of the saved timeline asset this sequence came from (null = unsaved). */
  timelineAssetId: null,
  renderJob: null,
});

let ui = initialUi();
let version = 0;
let cached = null;
const listeners = new Set();

function bump() {
  version += 1;
  cached = null;
  for (const fn of listeners) fn();
}

doc.subscribe(bump);
registerUnsavedProbe(() => doc.dirty);

export const sequenceDoc = doc;

function snapshot() {
  if (cached) return cached;
  const seq = doc.sequence;
  const selection = ui.selection.filter((id) => findClip(seq, id));
  const videoTrack = seq.tracks.find((t) => t.id === ui.targetVideoTrackId && t.kind === 'video')
    || seq.tracks.find((t) => t.kind === 'video');
  const audioTrack = seq.tracks.find((t) => t.id === ui.targetAudioTrackId && t.kind === 'audio')
    || seq.tracks.find((t) => t.kind === 'audio');
  cached = {
    version,
    seq,
    ui,
    selection,
    dirty: doc.dirty,
    canUndo: doc.canUndo,
    canRedo: doc.canRedo,
    duration: sequenceDuration(seq),
    targetVideoTrackId: videoTrack?.id || null,
    targetAudioTrackId: audioTrack?.id || null,
  };
  return cached;
}

export const getVideoEditorState = snapshot;

export function subscribeVideoEditor(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function useVideoEditor() {
  return useSyncExternalStore(subscribeVideoEditor, getVideoEditorState, getVideoEditorState);
}

export function setVideoEditorUi(patch) {
  ui = { ...ui, ...patch };
  bump();
}

export function resetVideoEditorUi() {
  ui = initialUi();
  bump();
}

export const clampZoom = (v) => Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, v));

export function setTool(tool) {
  if (TOOLS.some((t) => t.id === tool)) setVideoEditorUi({ tool });
}

export function selectClips(ids, { additive = false } = {}) {
  const next = additive
    ? [...new Set([...ui.selection, ...ids])]
    : [...ids];
  setVideoEditorUi({ selection: next });
}

export function toggleClipSelected(id) {
  const has = ui.selection.includes(id);
  setVideoEditorUi({ selection: has ? ui.selection.filter((x) => x !== id) : [...ui.selection, id] });
}

export function setPlayhead(frame) {
  const f = Math.max(0, Math.round(Number(frame) || 0));
  if (f !== ui.playhead) setVideoEditorUi({ playhead: f });
}

export function setMessage(message) {
  setVideoEditorUi({ message: message || null });
}
