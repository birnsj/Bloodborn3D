/**
 * Video sequence (timeline) model. Engine-neutral plain data: no React, no Three.js, no Node.
 *
 * A sequence is what the Video Editor saves: tracks of clips that point at project assets by id.
 * All times are integer frames at the sequence fps, so edits never drift. Source ranges
 * (`inFrame` / `outFrame`, out exclusive) are in the same frame unit, already converted from
 * the source file's own rate; the render step handles any real fps difference.
 *
 * Invariants (kept by `sanitizeSequence`, checked by `normalizeSequence`):
 *  - clips on one track never overlap, and are sorted by `startFrame`;
 *  - a transition lives on the clip that follows the cut and needs the clips to be adjacent;
 *  - a Cross Dissolve is centred on the cut and needs spare source frames ("handles") on both
 *    sides, so the timeline length never changes; a Dip to Black needs none.
 */
import { createId } from './ids.js';

export const SEQUENCE_SCHEMA_VERSION = 1;
export const SEQUENCE_FPS_MIN = 1;
export const SEQUENCE_FPS_MAX = 120;
export const SEQUENCE_SIZE_MIN = 16;
export const SEQUENCE_SIZE_MAX = 7680;
export const CLIP_SPEED_MIN = 0.25;
export const CLIP_SPEED_MAX = 4;
export const CLIP_VOLUME_MAX = 4;
export const TRACK_KINDS = Object.freeze(['video', 'audio']);
export const TRANSITION_TYPES = Object.freeze(['crossDissolve', 'dipToBlack']);
export const TRANSITION_LABELS = Object.freeze({
  crossDissolve: 'Cross Dissolve',
  dipToBlack: 'Dip to Black',
});
export const TRANSITION_DEFAULT_SECONDS = 1;
export const SEQUENCE_MAX_TRACKS = 16;

export class SequenceError extends Error {
  constructor(message, code = 'INVALID_SEQUENCE') {
    super(message);
    this.name = 'SequenceError';
    this.code = code;
  }
}

const isInt = (v) => Number.isInteger(v);
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
export const cloneSequence = (seq) => JSON.parse(JSON.stringify(seq));

// ---------------------------------------------------------------------------------------------
// Time helpers
// ---------------------------------------------------------------------------------------------

export function framesToTimecode(frames, fps) {
  const f = Math.max(0, Math.round(Number(frames) || 0));
  const rate = Math.max(1, Math.round(Number(fps) || 30));
  const ff = f % rate;
  const totalSec = Math.floor(f / rate);
  const pad = (n) => String(n).padStart(2, '0');
  return `${pad(Math.floor(totalSec / 3600))}:${pad(Math.floor(totalSec / 60) % 60)}:${pad(totalSec % 60)}:${pad(ff)}`;
}

/** Parse `HH:MM:SS:FF`, `MM:SS:FF`, `SS:FF` or a plain frame count. Returns null when invalid. */
export function timecodeToFrames(text, fps) {
  const rate = Math.max(1, Math.round(Number(fps) || 30));
  const raw = String(text ?? '').trim();
  if (!raw) return null;
  const parts = raw.split(/[:;.]/);
  if (parts.some((p) => !/^\d+$/.test(p))) return null;
  const nums = parts.map(Number);
  if (nums.length === 1) return nums[0];
  if (nums.length > 4) return null;
  const ff = nums.pop();
  let seconds = 0;
  for (const n of nums) seconds = seconds * 60 + n;
  return seconds * rate + ff;
}

// ---------------------------------------------------------------------------------------------
// Clip / track queries
// ---------------------------------------------------------------------------------------------

/** Length of a clip on the timeline, in frames. */
export function clipDuration(clip) {
  return Math.max(1, Math.round((clip.outFrame - clip.inFrame) / clip.speed));
}

export const clipEnd = (clip) => clip.startFrame + clipDuration(clip);

export function sequenceDuration(seq) {
  let end = 0;
  for (const track of seq.tracks) for (const clip of track.clips) end = Math.max(end, clipEnd(clip));
  return end;
}

export function findTrack(seq, trackId) {
  return seq.tracks.find((t) => t.id === trackId) || null;
}

/** @returns {{ track: object, clip: object, trackIndex: number, clipIndex: number } | null} */
export function findClip(seq, clipId) {
  for (let trackIndex = 0; trackIndex < seq.tracks.length; trackIndex += 1) {
    const track = seq.tracks[trackIndex];
    const clipIndex = track.clips.findIndex((c) => c.id === clipId);
    if (clipIndex >= 0) return { track, clip: track.clips[clipIndex], trackIndex, clipIndex };
  }
  return null;
}

/** Clip on `trackId` that covers `frame`, or null. */
export function clipAtFrame(seq, trackId, frame) {
  const track = findTrack(seq, trackId);
  return track?.clips.find((c) => frame >= c.startFrame && frame < clipEnd(c)) || null;
}

/** Clips (any track) that are active at `frame`, bottom track first (video) for stacking. */
export function activeClipsAt(seq, frame) {
  const out = [];
  seq.tracks.forEach((track, trackIndex) => {
    const clip = track.clips.find((c) => frame >= c.startFrame && frame < clipEnd(c));
    if (clip) out.push({ track, clip, trackIndex });
  });
  return out;
}

/** Tracks whose clips are audible / visible given mute and solo state. */
export function trackIsActive(seq, track) {
  if (track.muted) return false;
  const soloed = seq.tracks.some((t) => t.kind === track.kind && t.solo);
  return soloed ? Boolean(track.solo) : true;
}

/** Clips starting at or after `frame`, on one track or on all tracks (Track Select Forward). */
export function clipsForward(seq, frame, trackId = null) {
  const ids = [];
  for (const track of seq.tracks) {
    if (trackId && track.id !== trackId) continue;
    for (const clip of track.clips) if (clipEnd(clip) > frame) ids.push(clip.id);
  }
  return ids;
}

/** Previous clip on the same track when it ends exactly where `clip` starts (a cut), else null. */
export function adjacentBefore(track, clip) {
  const idx = track.clips.findIndex((c) => c.id === clip.id);
  const prev = idx > 0 ? track.clips[idx - 1] : null;
  return prev && clipEnd(prev) === clip.startFrame ? prev : null;
}

export function adjacentAfter(track, clip) {
  const idx = track.clips.findIndex((c) => c.id === clip.id);
  const next = idx >= 0 && idx < track.clips.length - 1 ? track.clips[idx + 1] : null;
  return next && next.startFrame === clipEnd(clip) ? next : null;
}

/** Source frames before the clip's in-point / after its out-point, in timeline frames. */
export const headHandle = (clip) => Math.floor(clip.inFrame / clip.speed);
export const tailHandle = (clip) => (
  clip.sourceFrames == null ? Infinity : Math.floor((clip.sourceFrames - clip.outFrame) / clip.speed)
);

/** Longest transition (frames) that fits the cut between `prev` and `clip`. */
export function maxTransitionFrames(prev, clip, type) {
  const limit = 2 * Math.min(clipDuration(prev), clipDuration(clip));
  if (type === 'dipToBlack') return limit;
  if (type !== 'crossDissolve') return 0;
  return Math.max(0, Math.min(limit, 2 * headHandle(clip) + 1, 2 * tailHandle(prev)));
}

/** The two halves of a transition of `frames`, before the cut and after the cut. */
export const transitionHalves = (frames) => ({ before: Math.floor(frames / 2), after: frames - Math.floor(frames / 2) });

// ---------------------------------------------------------------------------------------------
// Constructors
// ---------------------------------------------------------------------------------------------

export function createTrack(kind, name, index = 1) {
  if (!TRACK_KINDS.includes(kind)) throw new SequenceError(`Unknown track kind: ${kind}`);
  return {
    id: createId('trk'),
    kind,
    name: name || `${kind === 'video' ? 'V' : 'A'}${index}`,
    muted: false,
    solo: false,
    locked: false,
    clips: [],
  };
}

export function createSequence({
  name = 'Sequence 1', fps = 30, width = 1920, height = 1080, videoTracks = 2, audioTracks = 2,
} = {}) {
  const tracks = [];
  // Video tracks stack bottom-up (V1 lowest), like Premiere; the UI draws V2 above V1.
  for (let i = 1; i <= videoTracks; i += 1) tracks.push(createTrack('video', null, i));
  for (let i = 1; i <= audioTracks; i += 1) tracks.push(createTrack('audio', null, i));
  return {
    schemaVersion: SEQUENCE_SCHEMA_VERSION,
    id: createId('seq'),
    name: String(name || 'Sequence 1'),
    fps: clamp(Number(fps) || 30, SEQUENCE_FPS_MIN, SEQUENCE_FPS_MAX),
    width: clamp(Math.round(Number(width) || 1920), SEQUENCE_SIZE_MIN, SEQUENCE_SIZE_MAX),
    height: clamp(Math.round(Number(height) || 1080), SEQUENCE_SIZE_MIN, SEQUENCE_SIZE_MAX),
    tracks,
    markers: [],
    markIn: null,
    markOut: null,
  };
}

/**
 * Build a clip. `sourceFrames` is the whole source length (needed to bound trims and slips);
 * when only a range is given the clip assumes the source ends at `outFrame`.
 */
export function createClip({
  assetId, media = 'video', name = '', startFrame = 0, inFrame = 0, outFrame, sourceFrames = null,
  hasAudio = true, speed = 1, volume = 1, opacity = 1,
} = {}) {
  if (!assetId || typeof assetId !== 'string') throw new SequenceError('A clip needs an asset id');
  if (!TRACK_KINDS.includes(media)) throw new SequenceError(`Unknown clip media: ${media}`);
  const out = outFrame ?? sourceFrames;
  if (!isInt(out) || !isInt(inFrame) || inFrame < 0 || out <= inFrame) {
    throw new SequenceError('Clip needs a valid source range');
  }
  return {
    id: createId('clip'),
    assetId,
    /** 'video' clips (picture + their own sound) go on video tracks, 'audio' clips on audio tracks. */
    media,
    name: String(name || ''),
    startFrame: Math.max(0, Math.round(startFrame)),
    inFrame,
    outFrame: out,
    sourceFrames: sourceFrames ?? out,
    hasAudio: Boolean(hasAudio),
    speed: clamp(Number(speed) || 1, CLIP_SPEED_MIN, CLIP_SPEED_MAX),
    volume: clamp(Number(volume) || 0, 0, CLIP_VOLUME_MAX),
    opacity: clamp(Number(opacity) || 0, 0, 1),
    fadeInFrames: 0,
    fadeOutFrames: 0,
    transitionIn: null,
  };
}

// ---------------------------------------------------------------------------------------------
// Sanitize (called after every edit) and strict normalize (called on load)
// ---------------------------------------------------------------------------------------------

/** Trim the end of `clip` so it stops at timeline frame `endFrame`. */
export function setClipTimelineEnd(clip, endFrame) {
  const frames = Math.max(1, endFrame - clip.startFrame);
  clip.outFrame = clip.inFrame + Math.max(1, Math.round(frames * clip.speed));
  if (clip.sourceFrames != null && clip.outFrame > clip.sourceFrames) clip.outFrame = clip.sourceFrames;
}

/**
 * Repair a sequence after an edit: sort, resolve rounding overlaps, drop empty clips, clamp
 * fades and drop or shrink transitions that no longer fit. Mutates and returns `seq`.
 */
export function sanitizeSequence(seq) {
  for (const track of seq.tracks) {
    track.clips.sort((a, b) => a.startFrame - b.startFrame);
    for (let i = 1; i < track.clips.length; i += 1) {
      const prev = track.clips[i - 1];
      const cur = track.clips[i];
      if (clipEnd(prev) > cur.startFrame) setClipTimelineEnd(prev, cur.startFrame);
    }
    track.clips = track.clips.filter((c) => c.outFrame > c.inFrame && c.startFrame >= 0);
    for (let i = 0; i < track.clips.length; i += 1) {
      const clip = track.clips[i];
      const dur = clipDuration(clip);
      clip.fadeInFrames = clamp(Math.round(clip.fadeInFrames || 0), 0, dur);
      clip.fadeOutFrames = clamp(Math.round(clip.fadeOutFrames || 0), 0, dur - clip.fadeInFrames);
      const tr = clip.transitionIn;
      if (!tr) continue;
      const prev = i > 0 ? track.clips[i - 1] : null;
      const max = track.kind === 'video' && prev && clipEnd(prev) === clip.startFrame
        ? maxTransitionFrames(prev, clip, tr.type) : 0;
      const frames = Math.min(Math.round(tr.frames), max);
      clip.transitionIn = frames >= 2 ? { type: tr.type, frames } : null;
    }
  }
  seq.markers.sort((a, b) => a.frame - b.frame);
  return seq;
}

function requireInt(value, label, min = 0) {
  if (!isInt(value) || value < min) throw new SequenceError(`${label} must be a whole number >= ${min}`);
  return value;
}

function normalizeClip(raw, trackIndex) {
  if (!raw || typeof raw !== 'object') throw new SequenceError('Clip must be an object');
  if (typeof raw.id !== 'string' || !raw.id) throw new SequenceError('Clip is missing an id');
  if (typeof raw.assetId !== 'string' || !raw.assetId) throw new SequenceError('Clip is missing an asset id');
  const startFrame = requireInt(raw.startFrame, 'Clip start');
  const inFrame = requireInt(raw.inFrame, 'Clip in point');
  const outFrame = requireInt(raw.outFrame, 'Clip out point', inFrame + 1);
  const sourceFrames = raw.sourceFrames == null ? outFrame : requireInt(raw.sourceFrames, 'Source length', outFrame);
  const speed = Number(raw.speed ?? 1);
  if (!(speed >= CLIP_SPEED_MIN && speed <= CLIP_SPEED_MAX)) {
    throw new SequenceError(`Clip speed must be ${CLIP_SPEED_MIN}-${CLIP_SPEED_MAX}`);
  }
  const volume = Number(raw.volume ?? 1);
  const opacity = Number(raw.opacity ?? 1);
  if (!(volume >= 0 && volume <= CLIP_VOLUME_MAX)) throw new SequenceError('Clip volume is out of range');
  if (!(opacity >= 0 && opacity <= 1)) throw new SequenceError('Clip opacity is out of range');
  let transitionIn = null;
  if (raw.transitionIn) {
    if (!TRANSITION_TYPES.includes(raw.transitionIn.type)) {
      throw new SequenceError(`Unknown transition: ${raw.transitionIn.type}`);
    }
    transitionIn = {
      type: raw.transitionIn.type,
      frames: requireInt(raw.transitionIn.frames, 'Transition length', 2),
    };
  }
  const media = raw.media ?? 'video';
  if (!TRACK_KINDS.includes(media)) throw new SequenceError(`Unknown clip media: ${media}`);
  return {
    id: raw.id,
    assetId: raw.assetId,
    media,
    name: String(raw.name || ''),
    startFrame,
    inFrame,
    outFrame,
    sourceFrames,
    hasAudio: raw.hasAudio !== false,
    speed,
    volume,
    opacity,
    fadeInFrames: requireInt(raw.fadeInFrames ?? 0, 'Fade in'),
    fadeOutFrames: requireInt(raw.fadeOutFrames ?? 0, 'Fade out'),
    transitionIn,
    _track: trackIndex,
  };
}

/**
 * Strictly validate saved data and return a clean sequence. Structural problems and overlapping
 * clips throw `SequenceError`; transitions that no longer fit are repaired by `sanitizeSequence`.
 */
export function normalizeSequence(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new SequenceError('Sequence must be an object');
  if (raw.schemaVersion !== SEQUENCE_SCHEMA_VERSION) {
    throw new SequenceError(`Unsupported sequence schemaVersion: ${raw.schemaVersion}`, 'UNSUPPORTED_VERSION');
  }
  const fps = Number(raw.fps);
  if (!(fps >= SEQUENCE_FPS_MIN && fps <= SEQUENCE_FPS_MAX)) throw new SequenceError('Sequence fps is out of range');
  const size = (v, label) => {
    const n = requireInt(v, label, SEQUENCE_SIZE_MIN);
    if (n > SEQUENCE_SIZE_MAX) throw new SequenceError(`${label} is too large`);
    return n;
  };
  if (!Array.isArray(raw.tracks) || raw.tracks.length > SEQUENCE_MAX_TRACKS) {
    throw new SequenceError('Sequence tracks are missing or too many');
  }
  const seenIds = new Set();
  const unique = (id, label) => {
    if (typeof id !== 'string' || !id) throw new SequenceError(`${label} is missing an id`);
    if (seenIds.has(id)) throw new SequenceError(`Duplicate id: ${id}`);
    seenIds.add(id);
    return id;
  };
  const tracks = raw.tracks.map((t, trackIndex) => {
    if (!t || typeof t !== 'object') throw new SequenceError('Track must be an object');
    if (!TRACK_KINDS.includes(t.kind)) throw new SequenceError(`Unknown track kind: ${t.kind}`);
    const clips = (Array.isArray(t.clips) ? t.clips : []).map((c) => {
      const clip = normalizeClip(c, trackIndex);
      unique(clip.id, 'Clip');
      delete clip._track;
      return clip;
    }).sort((a, b) => a.startFrame - b.startFrame);
    for (let i = 1; i < clips.length; i += 1) {
      if (clipEnd(clips[i - 1]) > clips[i].startFrame) {
        throw new SequenceError(`Clips overlap on track ${t.name || trackIndex + 1}`, 'CLIP_OVERLAP');
      }
    }
    return {
      id: unique(t.id, 'Track'),
      kind: t.kind,
      name: String(t.name || ''),
      muted: Boolean(t.muted),
      solo: Boolean(t.solo),
      locked: Boolean(t.locked),
      clips,
    };
  });
  const markers = (Array.isArray(raw.markers) ? raw.markers : []).map((m) => ({
    id: unique(m?.id, 'Marker'),
    frame: requireInt(m.frame, 'Marker frame'),
    label: String(m.label || ''),
  }));
  const markIn = raw.markIn == null ? null : requireInt(raw.markIn, 'Mark in');
  const markOut = raw.markOut == null ? null : requireInt(raw.markOut, 'Mark out');
  if (markIn != null && markOut != null && markOut <= markIn) throw new SequenceError('Mark out must be after mark in');
  return sanitizeSequence({
    schemaVersion: SEQUENCE_SCHEMA_VERSION,
    id: typeof raw.id === 'string' && raw.id ? raw.id : createId('seq'),
    name: String(raw.name || 'Sequence'),
    fps,
    width: size(raw.width, 'Sequence width'),
    height: size(raw.height, 'Sequence height'),
    tracks,
    markers,
    markIn,
    markOut,
  });
}

/** Distinct asset ids a sequence uses (probe / render / missing-asset checks). */
export function sequenceAssetIds(seq) {
  const ids = new Set();
  for (const track of seq.tracks) for (const clip of track.clips) ids.add(clip.assetId);
  return [...ids];
}
