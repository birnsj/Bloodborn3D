import { clipEnd } from '../../core/videoSequence.js';

/** Layout numbers and pure math for the timeline view (no DOM, so it is unit-tested). */
export const HEADER_WIDTH = 168;
export const RULER_HEIGHT = 28;
export const TRACK_HEIGHT = Object.freeze({ video: 52, audio: 42 });
export const EDGE_PX = 7;
export const SNAP_PX = 9;
/** Empty room kept to the right of the last clip, in frames. */
export const TAIL_FRAMES = 240;

export const frameToX = (frame, ppf) => frame * ppf;
export const xToFrame = (x, ppf) => Math.round(x / ppf);

/** Every edit point worth snapping to: 0, playhead, clip edges, markers and the In/Out marks. */
export function snapPoints(seq, { exclude = [], playhead = null } = {}) {
  const skip = new Set(exclude);
  const points = new Set([0]);
  if (playhead != null) points.add(playhead);
  for (const track of seq.tracks) {
    for (const clip of track.clips) {
      if (skip.has(clip.id)) continue;
      points.add(clip.startFrame);
      points.add(clipEnd(clip));
    }
  }
  for (const m of seq.markers) points.add(m.frame);
  if (seq.markIn != null) points.add(seq.markIn);
  if (seq.markOut != null) points.add(seq.markOut);
  return [...points].sort((a, b) => a - b);
}

/** Snap `frame` to the nearest point within `thresholdPx`. */
export function snapFrame(frame, points, ppf, thresholdPx = SNAP_PX) {
  let best = null;
  let bestDist = thresholdPx / ppf;
  for (const p of points) {
    const d = Math.abs(p - frame);
    if (d <= bestDist) {
      best = p;
      bestDist = d;
    }
  }
  return best == null ? { frame, snapped: false } : { frame: best, snapped: true };
}

/**
 * Snap a moving clip: try both its start and its end against the points and keep the closer.
 * Returns the snapped START frame.
 */
export function snapClipStart(start, length, points, ppf, thresholdPx = SNAP_PX) {
  const a = snapFrame(start, points, ppf, thresholdPx);
  const b = snapFrame(start + length, points, ppf, thresholdPx);
  const da = a.snapped ? Math.abs(a.frame - start) : Infinity;
  const db = b.snapped ? Math.abs(b.frame - (start + length)) : Infinity;
  if (da === Infinity && db === Infinity) return { frame: start, snapped: false };
  return da <= db ? { frame: a.frame, snapped: true } : { frame: b.frame - length, snapped: true };
}

/** Which part of a clip a pointer is over: its two edges or its body. */
export function hitZone(xWithinClip, clipWidth) {
  const edge = Math.min(EDGE_PX, clipWidth / 3);
  if (xWithinClip <= edge) return 'start';
  if (xWithinClip >= clipWidth - edge) return 'end';
  return 'body';
}

const STEPS_SEC = [1, 2, 5, 10, 15, 30, 60, 120, 300, 600, 1800, 3600];

/**
 * Ruler ticks for the visible range. Labels sit on whole-second multiples chosen so they are at
 * least ~90px apart; sub-second zoom labels every few frames.
 */
export function rulerTicks(ppf, fps, fromFrame, toFrame) {
  const rate = Math.max(1, Math.round(fps));
  const minLabelPx = 90;
  const secStep = STEPS_SEC.find((s) => s * rate * ppf >= minLabelPx) || 3600;
  const labelEvery = secStep * rate;
  // Minor ticks divide the label spacing evenly, as fine as stays readable (>= 10px apart).
  const divisor = [10, 5, 4, 2].find((k) => labelEvery % k === 0 && (labelEvery / k) * ppf >= 10) || 1;
  const minor = labelEvery / divisor;
  const ticks = [];
  const first = Math.max(0, Math.floor(fromFrame / minor) * minor);
  for (let f = first; f <= toFrame; f += minor) {
    ticks.push({ frame: f, major: f % labelEvery === 0 });
  }
  return ticks;
}

export function contentFrames(duration, viewFrames) {
  return Math.max(duration + TAIL_FRAMES, viewFrames);
}
