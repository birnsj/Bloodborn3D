/**
 * Clip-level Animation library edits (engine-neutral tracks).
 * Trim / speed / reverse / strip root / match ends (smooth loop) — no Three.js.
 */

import { isRootPositionTrack, stripRootMotionFromTracks } from './rootMotionTracks.js';

/** @param {import('./animationClipSchema.js').AnimValueType} valueType */
export function strideForValueType(valueType) {
  switch (valueType) {
    case 'vector3':
    case 'color':
      return 3;
    case 'quaternion':
      return 4;
    default:
      return 1;
  }
}

function cloneTrack(track) {
  return {
    path: track.path,
    valueType: track.valueType,
    times: track.times.slice(),
    values: track.values.slice(),
  };
}

/** Sample a track at time (linear; quaternions use nearest key). */
export function sampleAnimTrackAt(track, time) {
  return sampleTrackAt(track, time);
}

function sampleTrackAt(track, time) {
  const stride = strideForValueType(track.valueType);
  const times = track.times;
  const values = track.values;
  const n = times.length;
  if (!n || values.length < stride) return null;
  if (time <= times[0]) {
    return values.slice(0, stride);
  }
  if (time >= times[n - 1]) {
    const i = (n - 1) * stride;
    return values.slice(i, i + stride);
  }
  let hi = 1;
  while (hi < n && times[hi] < time) hi += 1;
  const lo = hi - 1;
  const t0 = times[lo];
  const t1 = times[hi];
  const u = t1 > t0 ? (time - t0) / (t1 - t0) : 0;
  const a = lo * stride;
  const b = hi * stride;
  if (track.valueType === 'quaternion') {
    // Nearest key — avoid broken slerp edge cases in library edits.
    return u < 0.5
      ? values.slice(a, a + stride)
      : values.slice(b, b + stride);
  }
  const out = [];
  for (let c = 0; c < stride; c += 1) {
    const va = values[a + c];
    const vb = values[b + c];
    out.push(va + (vb - va) * u);
  }
  return out;
}

/**
 * Crop tracks to [start, end] (seconds), retime so start → 0.
 * @returns {{ tracks: object[], duration: number }|null}
 */
export function trimAnimationClip(tracks, duration, start, end) {
  const dur = Math.max(0, Number(duration) || 0);
  let t0 = Number(start);
  let t1 = Number(end);
  if (!Number.isFinite(t0)) t0 = 0;
  if (!Number.isFinite(t1)) t1 = dur;
  if (t0 < 0) t0 = 0;
  if (t1 > dur && dur > 0) t1 = dur;
  if (!(t1 > t0 + 1e-4)) return null;
  if (!Array.isArray(tracks) || !tracks.length) return null;

  const nextTracks = [];
  for (const track of tracks) {
    if (!track?.times?.length || !track?.values?.length) continue;
    const stride = strideForValueType(track.valueType);
    if (track.values.length % stride !== 0) continue;

    const times = [];
    const values = [];
    const pushKey = (t, sample) => {
      if (!sample || sample.length !== stride) return;
      if (times.length && Math.abs(times[times.length - 1] - t) < 1e-7) {
        for (let c = 0; c < stride; c += 1) values[values.length - stride + c] = sample[c];
        return;
      }
      times.push(t);
      for (let c = 0; c < stride; c += 1) values.push(sample[c]);
    };

    const startSample = sampleTrackAt(track, t0);
    pushKey(0, startSample);

    for (let i = 0; i < track.times.length; i += 1) {
      const t = track.times[i];
      if (t <= t0 + 1e-7 || t >= t1 - 1e-7) continue;
      const sample = track.values.slice(i * stride, i * stride + stride);
      pushKey(t - t0, sample);
    }

    const endSample = sampleTrackAt(track, t1);
    pushKey(t1 - t0, endSample);

    if (!times.length) continue;
    nextTracks.push({
      path: track.path,
      valueType: track.valueType,
      times,
      values,
    });
  }
  if (!nextTracks.length) return null;
  return { tracks: nextTracks, duration: t1 - t0 };
}

/**
 * Bake playback speed into track times. speed > 1 shortens the clip.
 * @returns {{ tracks: object[], duration: number }|null}
 */
export function scaleAnimationClipSpeed(tracks, duration, speed) {
  const rate = Number(speed);
  if (!Number.isFinite(rate) || rate < 0.05 || rate > 20) return null;
  if (!Array.isArray(tracks) || !tracks.length) return null;
  const factor = 1 / rate;
  const nextTracks = tracks.map((track) => {
    const t = cloneTrack(track);
    t.times = t.times.map((x) => x * factor);
    return t;
  });
  const dur = Math.max(0, Number(duration) || 0) * factor;
  return { tracks: nextTracks, duration: dur };
}

/**
 * Reverse track keys in time.
 * @returns {{ tracks: object[], duration: number }|null}
 */
export function reverseAnimationClip(tracks, duration) {
  if (!Array.isArray(tracks) || !tracks.length) return null;
  const dur = Math.max(0, Number(duration) || 0);
  const nextTracks = [];
  for (const track of tracks) {
    if (!track?.times?.length || !track?.values?.length) continue;
    const stride = strideForValueType(track.valueType);
    if (track.values.length % stride !== 0) continue;
    const n = track.times.length;
    const times = [];
    const values = [];
    for (let i = n - 1; i >= 0; i -= 1) {
      times.push(dur - track.times[i]);
      const base = i * stride;
      for (let c = 0; c < stride; c += 1) values.push(track.values[base + c]);
    }
    // Ensure ascending times if floating noise swapped endpoints
    let ok = true;
    for (let i = 1; i < times.length; i += 1) {
      if (times[i] < times[i - 1] - 1e-7) {
        ok = false;
        break;
      }
    }
    if (!ok) {
      const pairs = times.map((t, i) => ({
        t,
        v: values.slice(i * stride, i * stride + stride),
      }));
      pairs.sort((a, b) => a.t - b.t);
      times.length = 0;
      values.length = 0;
      for (const p of pairs) {
        times.push(p.t);
        for (const x of p.v) values.push(x);
      }
    }
    nextTracks.push({
      path: track.path,
      valueType: track.valueType,
      times,
      values,
    });
  }
  if (!nextTracks.length) return null;
  return { tracks: nextTracks, duration: dur };
}

/**
 * Bake strip-root-motion into saved tracks.
 * @returns {{ tracks: object[], duration: number, changed: boolean }|null}
 */
export function stripRootMotionAnimationClip(tracks, duration) {
  if (!Array.isArray(tracks) || !tracks.length) return null;
  const { tracks: next, changed } = stripRootMotionFromTracks(tracks);
  if (!changed) return { tracks: next, duration: Math.max(0, Number(duration) || 0), changed: false };
  return {
    tracks: next,
    duration: Math.max(0, Number(duration) || 0),
    changed: true,
  };
}

function smoothstep01(u) {
  const x = Math.max(0, Math.min(1, u));
  return x * x * (3 - 2 * x);
}

function lerpValues(a, b, t, valueType) {
  if (!a || !b || a.length !== b.length) return a ? a.slice() : null;
  if (valueType === 'quaternion' && a.length >= 4) {
    let ax = a[0];
    let ay = a[1];
    let az = a[2];
    let aw = a[3];
    let bx = b[0];
    let by = b[1];
    let bz = b[2];
    let bw = b[3];
    let dot = ax * bx + ay * by + az * bz + aw * bw;
    if (dot < 0) {
      bx = -bx;
      by = -by;
      bz = -bz;
      bw = -bw;
      dot = -dot;
    }
    let ox;
    let oy;
    let oz;
    let ow;
    if (dot > 0.9995) {
      ox = ax + (bx - ax) * t;
      oy = ay + (by - ay) * t;
      oz = az + (bz - az) * t;
      ow = aw + (bw - aw) * t;
    } else {
      const theta = Math.acos(Math.min(1, dot));
      const s = Math.sin(theta);
      const wa = Math.sin((1 - t) * theta) / s;
      const wb = Math.sin(t * theta) / s;
      ox = ax * wa + bx * wb;
      oy = ay * wa + by * wb;
      oz = az * wa + bz * wb;
      ow = aw * wa + bw * wb;
    }
    const mag = Math.hypot(ox, oy, oz, ow) || 1;
    return [ox / mag, oy / mag, oz / mag, ow / mag];
  }
  const out = [];
  for (let i = 0; i < a.length; i += 1) {
    out.push(a[i] + (b[i] - a[i]) * t);
  }
  return out;
}

/**
 * Default / clamp blend window for Match ends / Smooth loop (seconds).
 * @param {number} span loop length in seconds
 * @param {number} [requested] user value; omit for the suggested default
 * @returns {number}
 */
export function smoothLoopBlendWindowSec(span, requested = null) {
  const length = Math.max(0, Number(span) || 0);
  const maxWin = Math.min(0.75, length * 0.55);
  const fallback = Math.min(0.25, Math.max(1 / 30, length * 0.15));
  const raw = Number(requested);
  let window = Number.isFinite(raw) && raw > 0 ? raw : fallback;
  window = Math.min(window, maxWin);
  if (!(window > 1e-4)) return Math.min(1 / 30, maxWin || 1 / 30);
  return window;
}

/**
 * Match Out → In: leave the loop start pose alone; morph the last window
 * so the end pose equals the start (engine-neutral). Inserts dense keys in
 * the blend window so the morph is strong and smooth. Root XZ is left alone.
 * Uses In/Out when both are set; otherwise 0↔duration.
 * @param {import('./animationClipSchema.js').AnimTrack[]} tracks
 * @param {number} duration
 * @param {{ start?: number|null, end?: number|null, windowSec?: number, sampleFps?: number }} [params]
 * @returns {{ tracks: object[], duration: number, window: number }|null}
 */
export function smoothLoopAnimationClip(tracks, duration, params = {}) {
  const dur = Math.max(0, Number(duration) || 0);
  if (!Array.isArray(tracks) || !tracks.length || !(dur > 1e-3)) return null;

  let start = Number(params.start);
  let end = Number(params.end);
  const hasRange = Number.isFinite(start) && Number.isFinite(end) && end > start + 1e-4;
  if (!hasRange) {
    start = 0;
    end = dur;
  } else {
    start = Math.max(0, Math.min(dur, start));
    end = Math.max(0, Math.min(dur, end));
    if (!(end > start + 1e-4)) return null;
  }

  const span = end - start;
  const window = smoothLoopBlendWindowSec(span, params.windowSec);
  if (!(window > 1e-4) || !(span > window)) return null;
  const blendFrom = end - window;
  const sampleFps = Math.max(24, Math.min(60, Number(params.sampleFps) || 30));
  const step = 1 / sampleFps;

  const nextTracks = [];
  for (const track of tracks) {
    if (!track?.times?.length || !track?.values?.length) continue;
    const stride = strideForValueType(track.valueType);
    if (track.values.length % stride !== 0) continue;

    const sampleA = sampleTrackAt(track, start);
    if (!sampleA) {
      nextTracks.push(cloneTrack(track));
      continue;
    }

    const rootPos = track.valueType === 'vector3' && isRootPositionTrack(track.path);
    const times = track.times.slice();
    const values = track.values.slice();

    const ensureKey = (t) => {
      for (let i = 0; i < times.length; i += 1) {
        if (Math.abs(times[i] - t) < 1e-7) return i;
      }
      // Always seed from the original track so dense frames keep source motion.
      const sample = sampleTrackAt(track, t);
      if (!sample) return -1;
      let insert = times.length;
      for (let i = 0; i < times.length; i += 1) {
        if (times[i] > t) {
          insert = i;
          break;
        }
      }
      times.splice(insert, 0, t);
      values.splice(insert * stride, 0, ...sample);
      return insert;
    };

    // Add frames across the blend window so the Out→In morph is visible/smooth.
    for (let t = blendFrom; t < end - 1e-9; t += step) {
      ensureKey(t);
    }
    ensureKey(end);

    for (let i = 0; i < times.length; i += 1) {
      const t = times[i];
      if (t < blendFrom - 1e-7 || t > end + 1e-7) continue;
      const u = window > 1e-9 ? (t - blendFrom) / window : 1;
      // Stronger mid-window pull than plain smoothstep (still 0 at blendFrom, 1 at Out).
      const w = Math.pow(smoothstep01(u), 0.55);
      if (!(w > 1e-8)) continue;

      const base = i * stride;
      // Re-sample original motion at t (not the already-written key) for a clean morph.
      const cur = sampleTrackAt(track, t) || values.slice(base, base + stride);
      const atEnd = t >= end - 1e-7;
      const blended = atEnd
        ? sampleA.slice()
        : lerpValues(cur, sampleA, w, track.valueType);
      if (!blended) continue;
      if (rootPos && blended.length >= 3) {
        // Keep locomotion XZ; only match vertical bob toward In.
        values[base] = cur[0];
        values[base + 1] = atEnd ? sampleA[1] : blended[1];
        values[base + 2] = cur[2];
      } else {
        for (let c = 0; c < stride; c += 1) values[base + c] = blended[c];
      }
    }

    nextTracks.push({
      path: track.path,
      valueType: track.valueType,
      times,
      values,
    });
  }

  if (!nextTracks.length) return null;
  return { tracks: nextTracks, duration: dur, window };
}

/**
 * @param {'trim'|'speed'|'reverse'|'stripRoot'|'smoothLoop'} op
 * @param {object} [params]
 * @returns {{ tracks: object[], duration: number }|null}
 */
export function editAnimationClipTracks(tracks, duration, op, params = {}) {
  switch (op) {
    case 'trim':
      return trimAnimationClip(tracks, duration, params.start, params.end);
    case 'speed':
      return scaleAnimationClipSpeed(tracks, duration, params.speed);
    case 'reverse':
      return reverseAnimationClip(tracks, duration);
    case 'stripRoot': {
      const result = stripRootMotionAnimationClip(tracks, duration);
      if (!result?.changed) return null;
      return { tracks: result.tracks, duration: result.duration };
    }
    case 'smoothLoop':
      return smoothLoopAnimationClip(tracks, duration, params);
    default:
      return null;
  }
}
