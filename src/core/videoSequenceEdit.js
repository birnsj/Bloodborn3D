/**
 * Pure edit operations on a video sequence (see videoSequence.js). Every function takes a
 * sequence, returns a NEW sequence and never mutates its input, so the editor can undo by
 * swapping snapshots. Invalid requests throw `SequenceError`; positions that merely run past a
 * limit (source length, neighbour clip) are clamped, like dragging against a wall in Premiere.
 */
import { createId } from './ids.js';
import {
  CLIP_SPEED_MAX,
  CLIP_SPEED_MIN,
  CLIP_VOLUME_MAX,
  SEQUENCE_MAX_TRACKS,
  SequenceError,
  TRANSITION_TYPES,
  adjacentAfter,
  adjacentBefore,
  clipDuration,
  clipEnd,
  cloneSequence,
  createTrack,
  findClip,
  findTrack,
  maxTransitionFrames,
  sanitizeSequence,
  setClipTimelineEnd,
} from './videoSequence.js';

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const toInt = (v, label) => {
  const n = Math.round(Number(v));
  if (!Number.isFinite(n)) throw new SequenceError(`${label} must be a number`);
  return n;
};

function needClip(seq, clipId) {
  const hit = findClip(seq, clipId);
  if (!hit) throw new SequenceError(`Clip not found: ${clipId}`, 'CLIP_NOT_FOUND');
  return hit;
}

function needTrack(seq, trackId) {
  const track = findTrack(seq, trackId);
  if (!track) throw new SequenceError(`Track not found: ${trackId}`, 'TRACK_NOT_FOUND');
  return track;
}

function unlocked(track) {
  if (track.locked) throw new SequenceError(`Track ${track.name} is locked`, 'TRACK_LOCKED');
  return track;
}

/** Run `fn` on a copy and repair the result. */
function edit(seq, fn) {
  const next = cloneSequence(seq);
  fn(next);
  return sanitizeSequence(next);
}

// ---------------------------------------------------------------------------------------------
// Low-level clip surgery (mutates the clips it is given)
// ---------------------------------------------------------------------------------------------

/** Remove the head of `clip` so it starts at timeline frame `frame` (keeps the picture in place). */
function cutHead(clip, frame) {
  const delta = frame - clip.startFrame;
  clip.inFrame += Math.round(delta * clip.speed);
  clip.startFrame = frame;
  clip.fadeInFrames = 0;
  clip.transitionIn = null;
}

/** Split into [left, right] at `frame` (strictly inside the clip). Right gets a new id. */
function splitData(clip, frame) {
  const left = JSON.parse(JSON.stringify(clip));
  const right = JSON.parse(JSON.stringify(clip));
  setClipTimelineEnd(left, frame);
  right.id = createId('clip');
  right.startFrame = frame;
  right.inFrame = left.outFrame;
  right.fadeInFrames = 0;
  right.transitionIn = null;
  left.fadeOutFrames = 0;
  return [left, right];
}

/** Make [a, b) empty on a track: remove, trim or split the clips underneath. */
function clearRange(track, a, b) {
  if (b <= a) return;
  const kept = [];
  for (const clip of track.clips) {
    const s = clip.startFrame;
    const e = clipEnd(clip);
    if (e <= a || s >= b) {
      kept.push(clip);
    } else if (s < a && e > b) {
      const [left, right] = splitData(clip, a);
      cutHead(right, b);
      kept.push(left, right);
    } else if (s < a) {
      setClipTimelineEnd(clip, a);
      clip.fadeOutFrames = 0;
      kept.push(clip);
    } else if (e > b) {
      cutHead(clip, b);
      kept.push(clip);
    }
  }
  track.clips = kept;
}

/** Shift every clip that starts at or after `from` by `delta` frames. */
function shiftFrom(track, from, delta) {
  for (const clip of track.clips) if (clip.startFrame >= from) clip.startFrame += delta;
}

function checkMedia(track, clip) {
  if ((clip.media || 'video') !== track.kind) {
    throw new SequenceError(`A ${clip.media || 'video'} clip cannot go on an ${track.kind} track`, 'WRONG_TRACK_KIND');
  }
}

// ---------------------------------------------------------------------------------------------
// Adding, moving, splitting, deleting
// ---------------------------------------------------------------------------------------------

/**
 * Put a clip on a track. `overwrite` replaces whatever is underneath; `insert` splits the clip
 * under the start frame and pushes everything after it to the right.
 */
export function addClip(seq, trackId, clip, { mode = 'overwrite' } = {}) {
  if (!['overwrite', 'insert'].includes(mode)) throw new SequenceError(`Unknown placement mode: ${mode}`);
  return edit(seq, (next) => {
    const track = unlocked(needTrack(next, trackId));
    const placed = JSON.parse(JSON.stringify(clip));
    checkMedia(track, placed);
    placed.startFrame = Math.max(0, toInt(placed.startFrame, 'Start frame'));
    placed.transitionIn = null;
    const dur = clipDuration(placed);
    if (mode === 'insert') {
      const under = track.clips.find((c) => placed.startFrame > c.startFrame && placed.startFrame < clipEnd(c));
      if (under) {
        const [left, right] = splitData(under, placed.startFrame);
        track.clips = track.clips.filter((c) => c.id !== under.id).concat(left, right);
      }
      shiftFrom(track, placed.startFrame, dur);
    } else {
      clearRange(track, placed.startFrame, placed.startFrame + dur);
    }
    track.clips.push(placed);
  });
}

/** Drag a clip to a new start (and optionally another track of the same kind), overwriting. */
export function moveClip(seq, clipId, { startFrame, trackId = null }) {
  return edit(seq, (next) => {
    const { track, clip } = needClip(next, clipId);
    unlocked(track);
    const dest = trackId ? unlocked(needTrack(next, trackId)) : track;
    checkMedia(dest, clip);
    track.clips = track.clips.filter((c) => c.id !== clipId);
    clip.startFrame = Math.max(0, toInt(startFrame, 'Start frame'));
    clip.transitionIn = null;
    clearRange(dest, clip.startFrame, clip.startFrame + clipDuration(clip));
    dest.clips.push(clip);
  });
}

/** Razor one clip at a timeline frame (strictly inside the clip). */
export function splitClipAt(seq, clipId, frame) {
  return edit(seq, (next) => {
    const { track, clip } = needClip(next, clipId);
    unlocked(track);
    const at = toInt(frame, 'Split frame');
    if (at <= clip.startFrame || at >= clipEnd(clip)) {
      throw new SequenceError('Split point must be inside the clip', 'INVALID_SPLIT');
    }
    const [left, right] = splitData(clip, at);
    track.clips = track.clips.filter((c) => c.id !== clipId).concat(left, right);
  });
}

/** Razor every clip under `frame` on the given tracks (all unlocked tracks when omitted). */
export function splitAtFrame(seq, frame, trackIds = null) {
  return edit(seq, (next) => {
    const at = toInt(frame, 'Split frame');
    for (const track of next.tracks) {
      if (track.locked || (trackIds && !trackIds.includes(track.id))) continue;
      const under = track.clips.find((c) => at > c.startFrame && at < clipEnd(c));
      if (!under) continue;
      const [left, right] = splitData(under, at);
      track.clips = track.clips.filter((c) => c.id !== under.id).concat(left, right);
    }
  });
}

export function deleteClips(seq, clipIds) {
  const ids = new Set(clipIds);
  return edit(seq, (next) => {
    for (const id of ids) unlocked(needClip(next, id).track);
    for (const track of next.tracks) track.clips = track.clips.filter((c) => !ids.has(c.id));
  });
}

/** Delete and close the gap on each affected track. */
export function rippleDeleteClips(seq, clipIds) {
  const ids = new Set(clipIds);
  return edit(seq, (next) => {
    for (const id of ids) unlocked(needClip(next, id).track);
    for (const track of next.tracks) {
      const doomed = track.clips.filter((c) => ids.has(c.id)).sort((a, b) => b.startFrame - a.startFrame);
      for (const clip of doomed) {
        const dur = clipDuration(clip);
        const from = clipEnd(clip);
        track.clips = track.clips.filter((c) => c.id !== clip.id);
        shiftFrom(track, from, -dur);
      }
    }
  });
}

/** Lift: remove [a, b) from the tracks and leave a gap. */
export function liftRange(seq, startFrame, endFrame, trackIds = null) {
  return edit(seq, (next) => {
    const a = toInt(startFrame, 'Range start');
    const b = toInt(endFrame, 'Range end');
    if (b <= a) throw new SequenceError('Range end must be after range start', 'INVALID_RANGE');
    for (const track of next.tracks) {
      if (track.locked || (trackIds && !trackIds.includes(track.id))) continue;
      clearRange(track, a, b);
    }
  });
}

/** Extract: lift [a, b) and close the gap. */
export function extractRange(seq, startFrame, endFrame, trackIds = null) {
  return edit(seq, (next) => {
    const a = toInt(startFrame, 'Range start');
    const b = toInt(endFrame, 'Range end');
    if (b <= a) throw new SequenceError('Range end must be after range start', 'INVALID_RANGE');
    for (const track of next.tracks) {
      if (track.locked || (trackIds && !trackIds.includes(track.id))) continue;
      clearRange(track, a, b);
      shiftFrom(track, b, -(b - a));
    }
  });
}

// ---------------------------------------------------------------------------------------------
// Trimming: normal, ripple, roll, slip, slide
// ---------------------------------------------------------------------------------------------

function neighbours(track, clip) {
  const idx = track.clips.findIndex((c) => c.id === clip.id);
  return { prev: idx > 0 ? track.clips[idx - 1] : null, next: track.clips[idx + 1] || null };
}

/** Largest timeline end the clip can reach before its source runs out. */
function maxEndForSource(clip) {
  if (clip.sourceFrames == null) return Infinity;
  return clip.startFrame + Math.floor((clip.sourceFrames - clip.inFrame) / clip.speed);
}

/** Drag one edge of a clip. Cannot run into a neighbour or past the source. */
export function trimClip(seq, clipId, edge, toFrame) {
  if (!['start', 'end'].includes(edge)) throw new SequenceError(`Unknown edge: ${edge}`);
  return edit(seq, (next) => {
    const { track, clip } = needClip(next, clipId);
    unlocked(track);
    const { prev, next: following } = neighbours(track, clip);
    const target = toInt(toFrame, 'Trim frame');
    if (edge === 'end') {
      const hi = Math.min(following ? following.startFrame : Infinity, maxEndForSource(clip));
      setClipTimelineEnd(clip, clamp(target, clip.startFrame + 1, hi));
      return;
    }
    const lo = Math.max(prev ? clipEnd(prev) : 0, clip.startFrame - Math.floor(clip.inFrame / clip.speed));
    const end = clipEnd(clip);
    const start = clamp(target, lo, end - 1);
    const delta = start - clip.startFrame;
    clip.inFrame = Math.max(0, clip.inFrame + Math.round(delta * clip.speed));
    clip.startFrame = start;
    // Hold the tail where it was: rounding must not move the out point.
    setClipTimelineEnd(clip, end);
  });
}

/** Trim an edge and shift everything after it on the track so no gap opens or closes. */
export function rippleTrim(seq, clipId, edge, toFrame) {
  if (!['start', 'end'].includes(edge)) throw new SequenceError(`Unknown edge: ${edge}`);
  return edit(seq, (next) => {
    const { track, clip } = needClip(next, clipId);
    unlocked(track);
    const target = toInt(toFrame, 'Trim frame');
    const oldEnd = clipEnd(clip);
    if (edge === 'end') {
      setClipTimelineEnd(clip, clamp(target, clip.startFrame + 1, maxEndForSource(clip)));
      shiftFrom(track, oldEnd, clipEnd(clip) - oldEnd);
      return;
    }
    // Head trim keeps the clip where it is; the clips after it move.
    const lowest = clip.startFrame - Math.floor(clip.inFrame / clip.speed);
    const start = clamp(target, lowest, oldEnd - 1);
    const delta = start - clip.startFrame;
    clip.inFrame = Math.max(0, clip.inFrame + Math.round(delta * clip.speed));
    const newDur = Math.max(1, Math.round((clip.outFrame - clip.inFrame) / clip.speed));
    clip.fadeInFrames = 0;
    clip.transitionIn = null;
    shiftFrom(track, oldEnd, clip.startFrame + newDur - oldEnd);
  });
}

/** Rolling edit: move the cut in front of `clipId` (its previous clip's out and its own in). */
export function rollEdit(seq, clipId, toFrame) {
  return edit(seq, (next) => {
    const { track, clip } = needClip(next, clipId);
    unlocked(track);
    const prev = adjacentBefore(track, clip);
    if (!prev) throw new SequenceError('Rolling edit needs a clip that touches this one', 'NO_ADJACENT_CLIP');
    const cut = clip.startFrame;
    const target = toInt(toFrame, 'Cut frame');
    const lo = Math.max(prev.startFrame + 1, cut - Math.floor(clip.inFrame / clip.speed));
    const prevRoom = prev.sourceFrames == null ? Infinity : Math.floor((prev.sourceFrames - prev.outFrame) / prev.speed);
    const hi = Math.min(clipEnd(clip) - 1, cut + prevRoom);
    const at = clamp(target, lo, hi);
    const delta = at - cut;
    if (delta === 0) return;
    const oldEnd = clipEnd(clip);
    // Both clips end up touching at exactly `at`, whatever their speeds round to.
    setClipTimelineEnd(prev, at);
    clip.inFrame += Math.round(delta * clip.speed);
    clip.startFrame = at;
    setClipTimelineEnd(clip, oldEnd);
  });
}

/** Slip: change which part of the source a clip shows without moving it. */
export function slipClip(seq, clipId, deltaFrames) {
  return edit(seq, (next) => {
    const { track, clip } = needClip(next, clipId);
    unlocked(track);
    const want = Math.round(toInt(deltaFrames, 'Slip amount') * clip.speed);
    const maxForward = clip.sourceFrames == null ? Infinity : clip.sourceFrames - clip.outFrame;
    const delta = clamp(want, -clip.inFrame, maxForward);
    clip.inFrame += delta;
    clip.outFrame += delta;
  });
}

/** Slide: move a clip while its touching neighbours give or take the difference. */
export function slideClip(seq, clipId, deltaFrames) {
  return edit(seq, (next) => {
    const { track, clip } = needClip(next, clipId);
    unlocked(track);
    const { prev, next: following } = neighbours(track, clip);
    const leftAdj = adjacentBefore(track, clip);
    const rightAdj = adjacentAfter(track, clip);
    let lo = -Infinity;
    let hi = Infinity;
    if (leftAdj) {
      lo = Math.max(lo, -(clipDuration(leftAdj) - 1));
      hi = Math.min(hi, tailRoom(leftAdj));
    } else {
      lo = Math.max(lo, -(clip.startFrame - (prev ? clipEnd(prev) : 0)));
    }
    if (rightAdj) {
      hi = Math.min(hi, clipDuration(rightAdj) - 1);
      lo = Math.max(lo, -Math.floor(rightAdj.inFrame / rightAdj.speed));
    } else {
      hi = Math.min(hi, following ? following.startFrame - clipEnd(clip) : Infinity);
    }
    const delta = clamp(toInt(deltaFrames, 'Slide amount'), lo, hi);
    if (delta === 0) return;
    const end = clipEnd(clip);
    if (leftAdj) setClipTimelineEnd(leftAdj, clip.startFrame + delta);
    if (rightAdj) {
      const rightEnd = clipEnd(rightAdj);
      rightAdj.inFrame += Math.round(delta * rightAdj.speed);
      rightAdj.startFrame = end + delta;
      setClipTimelineEnd(rightAdj, rightEnd);
    }
    clip.startFrame += delta;
  });
}

const tailRoom = (clip) => (clip.sourceFrames == null
  ? Infinity : Math.floor((clip.sourceFrames - clip.outFrame) / clip.speed));

// ---------------------------------------------------------------------------------------------
// Clip properties and transitions
// ---------------------------------------------------------------------------------------------

/**
 * Change speed, volume, opacity, fades or name. A speed change keeps the clip's start and the
 * clips after it are pushed right if it gets longer (they are left alone if it gets shorter).
 */
export function setClipProps(seq, clipId, patch) {
  return edit(seq, (next) => {
    const { track, clip } = needClip(next, clipId);
    unlocked(track);
    if ('name' in patch) clip.name = String(patch.name || '');
    if ('volume' in patch) {
      const v = Number(patch.volume);
      if (!(v >= 0 && v <= CLIP_VOLUME_MAX)) throw new SequenceError(`Volume must be 0-${CLIP_VOLUME_MAX}`, 'INVALID_PARAMS');
      clip.volume = v;
    }
    if ('opacity' in patch) {
      const v = Number(patch.opacity);
      if (!(v >= 0 && v <= 1)) throw new SequenceError('Opacity must be 0-1', 'INVALID_PARAMS');
      clip.opacity = v;
    }
    for (const key of ['fadeInFrames', 'fadeOutFrames']) {
      if (key in patch) {
        const v = Number(patch[key]);
        if (!(v >= 0)) throw new SequenceError('Fades cannot be negative', 'INVALID_PARAMS');
        clip[key] = Math.round(v);
      }
    }
    if ('speed' in patch) {
      const v = Number(patch.speed);
      if (!(v >= CLIP_SPEED_MIN && v <= CLIP_SPEED_MAX)) {
        throw new SequenceError(`Speed must be ${CLIP_SPEED_MIN}-${CLIP_SPEED_MAX}`, 'INVALID_PARAMS');
      }
      const oldEnd = clipEnd(clip);
      clip.speed = v;
      const grown = clipEnd(clip) - oldEnd;
      if (grown > 0) shiftFrom(track, oldEnd, grown);
    }
  });
}

/**
 * Set or clear the transition on the cut in front of `clipId`. `frames` is clamped to what the
 * source handles allow; throws when the clip does not touch a previous clip on a video track.
 */
export function setTransition(seq, clipId, type, frames = null) {
  return edit(seq, (next) => {
    const { track, clip } = needClip(next, clipId);
    unlocked(track);
    if (type == null) {
      clip.transitionIn = null;
      return;
    }
    if (!TRANSITION_TYPES.includes(type)) throw new SequenceError(`Unknown transition: ${type}`);
    if (track.kind !== 'video') throw new SequenceError('Transitions are for video tracks', 'WRONG_TRACK_KIND');
    const prev = adjacentBefore(track, clip);
    if (!prev) throw new SequenceError('Transitions need two clips that touch', 'NO_ADJACENT_CLIP');
    const max = maxTransitionFrames(prev, clip, type);
    if (max < 2) throw new SequenceError('Not enough spare source frames for this transition', 'NO_HANDLES');
    const want = frames == null ? Math.round(next.fps) : toInt(frames, 'Transition length');
    clip.transitionIn = { type, frames: clamp(want, 2, max) };
  });
}

// ---------------------------------------------------------------------------------------------
// Tracks, markers, in/out, sequence settings
// ---------------------------------------------------------------------------------------------

export function addTrackTo(seq, kind) {
  return edit(seq, (next) => {
    if (next.tracks.length >= SEQUENCE_MAX_TRACKS) throw new SequenceError('Too many tracks', 'TOO_MANY_TRACKS');
    const count = next.tracks.filter((t) => t.kind === kind).length;
    const track = createTrack(kind, null, count + 1);
    // New video tracks go above the last video track; new audio tracks go last.
    if (kind === 'video') {
      const lastVideo = next.tracks.map((t) => t.kind).lastIndexOf('video');
      next.tracks.splice(lastVideo + 1, 0, track);
    } else {
      next.tracks.push(track);
    }
  });
}

export function removeTrack(seq, trackId) {
  return edit(seq, (next) => {
    const track = needTrack(next, trackId);
    if (next.tracks.filter((t) => t.kind === track.kind).length <= 1) {
      throw new SequenceError(`Keep at least one ${track.kind} track`, 'LAST_TRACK');
    }
    unlocked(track);
    next.tracks = next.tracks.filter((t) => t.id !== trackId);
  });
}

export function setTrackProps(seq, trackId, patch) {
  return edit(seq, (next) => {
    const track = needTrack(next, trackId);
    if ('name' in patch) track.name = String(patch.name || '').slice(0, 24) || track.name;
    for (const key of ['muted', 'solo', 'locked']) if (key in patch) track[key] = Boolean(patch[key]);
  });
}

export function addMarker(seq, frame, label = '') {
  return edit(seq, (next) => {
    next.markers.push({ id: createId('mk'), frame: Math.max(0, toInt(frame, 'Marker frame')), label: String(label) });
  });
}

export function removeMarker(seq, markerId) {
  return edit(seq, (next) => {
    next.markers = next.markers.filter((m) => m.id !== markerId);
  });
}

/** Set the In and/or Out mark. Pass null to clear one; the two are kept in order. */
export function setInOut(seq, { markIn, markOut }) {
  return edit(seq, (next) => {
    if (markIn !== undefined) next.markIn = markIn == null ? null : Math.max(0, toInt(markIn, 'Mark in'));
    if (markOut !== undefined) next.markOut = markOut == null ? null : Math.max(0, toInt(markOut, 'Mark out'));
    if (next.markIn != null && next.markOut != null && next.markOut <= next.markIn) {
      if (markIn !== undefined) next.markOut = null;
      else next.markIn = null;
    }
  });
}

/** Match an EMPTY sequence to its first clip (Premiere's "match sequence settings"). */
export function retargetEmptySequence(seq, { fps, width, height }) {
  return edit(seq, (next) => {
    if (next.tracks.some((t) => t.clips.length)) {
      throw new SequenceError('Only an empty sequence can change its frame rate', 'SEQUENCE_NOT_EMPTY');
    }
    const rate = Number(fps);
    if (Number.isFinite(rate) && rate >= 1 && rate <= 120) next.fps = Math.round(rate * 1000) / 1000;
    for (const [key, v] of [['width', width], ['height', height]]) {
      const n = Math.round(Number(v));
      if (Number.isFinite(n) && n >= 16 && n <= 7680) next[key] = n;
    }
  });
}

export function setSequenceProps(seq, patch) {
  return edit(seq, (next) => {
    if ('name' in patch) next.name = String(patch.name || '').trim() || next.name;
    for (const key of ['width', 'height']) {
      if (key in patch) {
        const v = toInt(patch[key], key);
        if (v < 16 || v > 7680) throw new SequenceError(`${key} must be 16-7680`, 'INVALID_PARAMS');
        next[key] = v;
      }
    }
  });
}
