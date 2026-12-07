import {
  adjacentAfter,
  adjacentBefore,
  clipEnd,
  trackIsActive,
  transitionHalves,
} from '../../core/videoSequence.js';

/**
 * What the program monitor should be playing at a given frame. Pure: the engine in
 * monitorEngine.js turns these layers into media elements. A "layer" is one source being shown
 * or heard. A track normally has one (`main`); during a cross dissolve the neighbour clip adds
 * an `under` (outgoing, past its end) or `over` (incoming, before its start) layer.
 */

/** Ramp 0..1 over `n` frames at position `i`, sampled at the middle of the frame. */
const ramp = (i, n) => Math.min(1, Math.max(0, (i + 0.5) / n));

function sourceTime(seq, clip, frame) {
  return Math.max(0, (clip.inFrame + (frame - clip.startFrame) * clip.speed) / seq.fps);
}

/** Fade, dip and own-dissolve factor for a clip at `frame` (1 = fully present). */
function presence(clip, frame, nextClip) {
  const end = clipEnd(clip);
  const k = frame - clip.startFrame;
  let value = 1;
  if (clip.fadeInFrames > 0 && k < clip.fadeInFrames) value *= ramp(k, clip.fadeInFrames);
  if (clip.fadeOutFrames > 0 && frame >= end - clip.fadeOutFrames) value *= ramp(end - 1 - frame, clip.fadeOutFrames);
  const own = clip.transitionIn;
  if (own) {
    const { before, after } = transitionHalves(own.frames);
    if (own.type === 'dipToBlack' && k < after) value *= ramp(k, after);
    if (own.type === 'crossDissolve' && k < after) value *= ramp(k + before, own.frames);
  }
  const next = nextClip?.transitionIn;
  if (next?.type === 'dipToBlack') {
    const { before } = transitionHalves(next.frames);
    if (before > 0 && frame >= end - before) value *= ramp(end - 1 - frame, before);
  }
  return value;
}

/**
 * @param {object} seq
 * @param {number} frame
 * @param {(assetId: string) => (string|null)} urlFor
 * @returns {Array<{ key: string, kind: 'video'|'audio', src: string, time: number, rate: number,
 *   opacity: number, volume: number, z: number }>}
 */
export function computeMonitorLayers(seq, frame, urlFor) {
  const layers = [];
  seq.tracks.forEach((track, trackIndex) => {
    if (!trackIsActive(seq, track)) return;
    const isVideo = track.kind === 'video';
    const push = (slot, clip, f, opacity, gain) => {
      const src = urlFor(clip.assetId);
      if (!src) return;
      layers.push({
        key: `${track.id}:${slot}`,
        kind: isVideo ? 'video' : 'audio',
        src,
        time: sourceTime(seq, clip, f),
        rate: clip.speed,
        opacity: isVideo ? opacity : 1,
        volume: clip.hasAudio === false ? 0 : Math.min(1, clip.volume * gain),
        z: trackIndex * 10 + (slot === 'under' ? 0 : slot === 'main' ? 1 : 2),
      });
    };

    const clip = track.clips.find((c) => frame >= c.startFrame && frame < clipEnd(c));
    if (clip) {
      const next = adjacentAfter(track, clip);
      const gain = presence(clip, frame, next);
      push('main', clip, frame, clip.opacity * gain, gain);
      const own = clip.transitionIn;
      if (isVideo && own?.type === 'crossDissolve' && frame - clip.startFrame < transitionHalves(own.frames).after) {
        const prev = adjacentBefore(track, clip);
        if (prev) push('under', prev, frame, prev.opacity, 1);
      }
    }
    if (isVideo) {
      // Incoming clip of a dissolve that straddles the cut that is still ahead of the playhead.
      const ahead = track.clips.find((c) => c.startFrame > frame
        && c.transitionIn?.type === 'crossDissolve'
        && frame >= c.startFrame - transitionHalves(c.transitionIn.frames).before);
      const prev = ahead ? adjacentBefore(track, ahead) : null;
      if (ahead && prev && clip && prev.id === clip.id) {
        const pos = frame - (ahead.startFrame - transitionHalves(ahead.transitionIn.frames).before);
        push('over', ahead, frame, ahead.opacity * ramp(pos, ahead.transitionIn.frames), ramp(pos, ahead.transitionIn.frames));
      }
    }
  });
  return layers;
}

/** Largest box of the sequence's aspect ratio that fits inside the monitor stage. */
export function fitBox(stageW, stageH, ratio) {
  if (!(stageW > 0) || !(stageH > 0) || !(ratio > 0)) return { w: 0, h: 0 };
  let w = stageW;
  let h = w / ratio;
  if (h > stageH) {
    h = stageH;
    w = h * ratio;
  }
  return { w: Math.floor(w), h: Math.floor(h) };
}
