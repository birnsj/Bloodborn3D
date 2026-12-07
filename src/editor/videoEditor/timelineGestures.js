import { adjacentAfter, clipDuration, clipEnd, findClip } from '../../core/videoSequence.js';
import {
  moveClip,
  rippleTrim,
  rollEdit,
  slideClip,
  slipClip,
  trimClip,
} from '../../core/videoSequenceEdit.js';
import { snapClipStart, snapFrame, snapPoints } from './timelineGeometry.js';

/**
 * Pointer gestures on a clip. Each returns `{ update, end }`; `update` is called on every
 * pointer move and recomputes the result from the drag-start snapshot (`doc.live`), `end`
 * records one undo step. Returns null when the tool has nothing to do at that spot.
 */

const LABELS = {
  select: { body: 'Move clip', start: 'Trim clip', end: 'Trim clip' },
  ripple: 'Ripple edit',
  roll: 'Rolling edit',
  slip: 'Slip clip',
  slide: 'Slide clip',
};

/** Move several clips by the same amount without them trampling each other. */
function moveGroup(base, ids, delta, originals) {
  const order = [...ids].sort((a, b) => (delta > 0 ? originals[b] - originals[a] : originals[a] - originals[b]));
  return order.reduce((acc, id) => moveClip(acc, id, { startFrame: originals[id] + delta }), base);
}

export function beginClipGesture({
  tool, clipId, zone, pointerFrame, doc, selection, ppf, snapOn, playhead,
}) {
  const base = doc.sequence;
  const hit = findClip(base, clipId);
  if (!hit) return null;
  const ids = selection.includes(clipId) ? selection : [clipId];
  const points = snapPoints(base, { exclude: ids, playhead });
  const snap = (frame) => (snapOn ? snapFrame(frame, points, ppf).frame : frame);

  const originals = {};
  for (const id of ids) {
    const h = findClip(base, id);
    if (h) originals[id] = h.clip.startFrame;
  }
  const starts = Object.values(originals);
  const groupStart = Math.min(...starts);
  const groupEnd = Math.max(...ids.map((id) => clipEnd(findClip(base, id).clip)));

  /** Snapped, non-negative whole-group offset for a pointer position. */
  const groupDelta = (frame) => {
    let delta = frame - pointerFrame;
    if (snapOn) delta = snapClipStart(groupStart + delta, groupEnd - groupStart, points, ppf).frame - groupStart;
    return Math.max(delta, -groupStart);
  };

  let label;
  let compute;
  if (tool === 'select' && zone === 'body') {
    label = LABELS.select.body;
    compute = ({ frame, trackId }) => (b) => {
      const delta = groupDelta(frame);
      if (ids.length > 1) return moveGroup(b, ids, delta, originals);
      const here = findClip(b, clipId);
      const dest = trackId && trackId !== here.track.id ? trackId : null;
      return moveClip(b, clipId, { startFrame: originals[clipId] + delta, trackId: dest });
    };
  } else if (tool === 'select' && zone !== 'body') {
    label = LABELS.select[zone];
    compute = ({ frame }) => (b) => trimClip(b, clipId, zone, snap(frame));
  } else if (tool === 'ripple' && zone !== 'body') {
    label = LABELS.ripple;
    compute = ({ frame }) => (b) => rippleTrim(b, clipId, zone, snap(frame));
  } else if (tool === 'roll' && zone !== 'body') {
    const rightId = zone === 'start' ? clipId : adjacentAfter(hit.track, hit.clip)?.id;
    if (!rightId) return null;
    label = LABELS.roll;
    compute = ({ frame }) => (b) => rollEdit(b, rightId, snap(frame));
  } else if (tool === 'slip') {
    label = LABELS.slip;
    // Dragging the picture right shows earlier source, so the in point moves the other way.
    compute = ({ frame }) => (b) => slipClip(b, clipId, -(frame - pointerFrame));
  } else if (tool === 'slide') {
    label = LABELS.slide;
    compute = ({ frame }) => (b) => {
      const length = clipDuration(findClip(b, clipId).clip);
      const start = originals[clipId] + (frame - pointerFrame);
      const snapped = snapOn ? snapClipStart(start, length, points, ppf).frame : start;
      return slideClip(b, clipId, snapped - originals[clipId]);
    };
  } else {
    return null;
  }

  doc.beginLive();
  return {
    update(pointer) {
      doc.live(compute(pointer));
    },
    end() {
      doc.endLive(label);
    },
    cancel() {
      doc.cancelLive();
    },
  };
}
