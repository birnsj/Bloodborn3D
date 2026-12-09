/**
 * Suggest In/Out marks for a clean locomotion loop (engine-neutral, no Three.js).
 * Uses root XZ speed to avoid end slowdown, then picks the best pose seam in range.
 */

import { sampleAnimTrackAt } from './editAnimationClip.js';
import { scoreLoopSeam } from './loopSeamScore.js';
import { isRootPositionTrack } from './rootMotionTracks.js';

const SAMPLE_HZ = 30;
const MIN_LOOP_SEC = 0.35;
const MIN_LOOP_FRAC = 0.22;
const EDGE_PAD_FRAC = 0.04;
const SEARCH_STEP = 1 / 20;

function findRootPositionTrack(tracks) {
  if (!Array.isArray(tracks)) return null;
  for (const track of tracks) {
    if (track?.valueType === 'vector3' && isRootPositionTrack(track.path)) return track;
  }
  return null;
}

/**
 * Horizontal (XZ) speed samples from a root position track.
 * @returns {{ times: number[], speeds: number[] }|null}
 */
export function sampleRootHorizontalSpeed(tracks, duration, hz = SAMPLE_HZ) {
  const root = findRootPositionTrack(tracks);
  const dur = Math.max(0, Number(duration) || 0);
  if (!root || !(dur > 1e-3)) return null;

  const step = 1 / Math.max(8, Number(hz) || SAMPLE_HZ);
  const times = [];
  const speeds = [];
  let prev = sampleAnimTrackAt(root, 0);
  let prevT = 0;
  for (let t = step; t <= dur + 1e-9; t += step) {
    const sampleT = Math.min(dur, t);
    const cur = sampleAnimTrackAt(root, sampleT);
    if (!prev || !cur || prev.length < 3 || cur.length < 3) {
      prev = cur;
      prevT = sampleT;
      continue;
    }
    const dt = sampleT - prevT;
    if (!(dt > 1e-6)) continue;
    const dx = cur[0] - prev[0];
    const dz = cur[2] - prev[2];
    times.push(sampleT);
    speeds.push(Math.sqrt(dx * dx + dz * dz) / dt);
    prev = cur;
    prevT = sampleT;
  }
  if (times.length < 4) return null;
  return { times, speeds };
}

/**
 * Steady-gait window: after speed rises, before end slowdown.
 * @returns {{ start: number, end: number, peak: number }|null}
 */
export function findSteadyLocomotionWindow(speedProfile, duration) {
  const dur = Math.max(0, Number(duration) || 0);
  if (!speedProfile?.speeds?.length || !(dur > MIN_LOOP_SEC)) return null;

  const { times, speeds } = speedProfile;
  let peak = 0;
  for (const s of speeds) {
    if (s > peak) peak = s;
  }
  if (!(peak > 1e-4)) return null;

  const threshold = peak * 0.55;
  let firstHi = -1;
  let lastHi = -1;
  for (let i = 0; i < speeds.length; i += 1) {
    if (speeds[i] >= threshold) {
      if (firstHi < 0) firstHi = i;
      lastHi = i;
    }
  }
  if (firstHi < 0 || lastHi <= firstHi) return null;

  // Prefer cutting before the last ~15% if that tail is clearly slower (decel).
  let endIdx = lastHi;
  const tailStartT = dur * 0.7;
  let tailPeak = 0;
  let midPeak = 0;
  for (let i = 0; i < speeds.length; i += 1) {
    if (times[i] < dur * 0.25 || times[i] > dur * 0.7) continue;
    if (speeds[i] > midPeak) midPeak = speeds[i];
  }
  for (let i = 0; i < speeds.length; i += 1) {
    if (times[i] < tailStartT) continue;
    if (speeds[i] > tailPeak) tailPeak = speeds[i];
  }
  if (midPeak > 1e-4 && tailPeak < midPeak * 0.75) {
    // Walk backward from end until speed recovers near midPeak.
    for (let i = speeds.length - 1; i >= firstHi; i -= 1) {
      if (speeds[i] >= midPeak * 0.6) {
        endIdx = i;
        break;
      }
    }
  }

  const pad = dur * EDGE_PAD_FRAC;
  let start = Math.max(0, times[firstHi] - pad * 0.25);
  let end = Math.min(dur, times[endIdx] + pad * 0.1);
  // Keep a little headroom after rise so In is past the first acceleration.
  if (firstHi + 2 < times.length) {
    start = Math.max(start, times[Math.min(firstHi + 2, times.length - 1)]);
  }
  if (!(end > start + MIN_LOOP_SEC)) return null;
  return { start, end, peak };
}

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function snapFrame(t, fps = 30) {
  const rate = Math.max(1, Number(fps) || 30);
  return Math.round(t * rate) / rate;
}

function pickBestSeam(tracks, dur, inLo, inHi, outLo, outHi, minLen, step, prefer = null) {
  let best = null;
  for (let inT = inLo; inT <= inHi + 1e-9; inT += step) {
    const outMin = Math.max(outLo, inT + minLen);
    for (let outT = outMin; outT <= outHi + 1e-9; outT += step) {
      const seam = scoreLoopSeam(tracks, dur, { start: inT, end: outT });
      if (!Number.isFinite(seam.score)) continue;
      const lengthBonus = ((outT - inT) / Math.max(dur, 1e-6)) * 0.008;
      // Soft pull toward the user's marks so refine nudges instead of jumping.
      let seedPull = 0;
      if (prefer?.in != null && Number.isFinite(prefer.in)) {
        seedPull += Math.abs(inT - prefer.in) * 0.035;
      }
      if (prefer?.out != null && Number.isFinite(prefer.out)) {
        seedPull += Math.abs(outT - prefer.out) * 0.035;
      }
      const ranked = seam.score - lengthBonus + seedPull;
      if (!best || ranked < best.ranked) {
        best = {
          ranked,
          in: inT,
          out: outT,
          score: seam.score,
          grade: seam.grade,
        };
      }
    }
  }
  return best;
}

/**
 * Refine In/Out near the user's marks by pose/frame matching (local seam search).
 * @param {import('./animationClipSchema.js').AnimTrack[]} tracks
 * @param {number} duration
 * @param {{ in?: number|null, out?: number|null }} marks
 * @param {{ step?: number, radius?: number, fps?: number, minLoopSec?: number }} [options]
 * @returns {{
 *   in: number,
 *   out: number,
 *   score: number,
 *   grade: string,
 *   reason: string,
 *   window: null,
 *   mode: 'marks',
 * }|null}
 */
export function refineLoopPointsNearMarks(tracks, duration, marks = {}, options = {}) {
  const dur = Math.max(0, Number(duration) || 0);
  if (!Array.isArray(tracks) || !tracks.length || !(dur > 0.05)) return null;

  const fps = Math.max(1, Number(options.fps) || 30);
  const step = Math.max(1 / fps, Number(options.step) || (1 / fps));
  const minLen = Math.max(
    Math.min(MIN_LOOP_SEC, dur * 0.15),
    Number(options.minLoopSec) || 0,
    step * 2,
  );

  let seedIn = marks.in == null || !Number.isFinite(Number(marks.in))
    ? null
    : Number(marks.in);
  let seedOut = marks.out == null || !Number.isFinite(Number(marks.out))
    ? null
    : Number(marks.out);
  if (seedIn != null) seedIn = clamp(seedIn, 0, dur);
  if (seedOut != null) seedOut = clamp(seedOut, 0, dur);

  if (seedIn == null && seedOut == null) return null;

  // Default search radius: ~8 frames, or a bit of the seed loop length.
  const seedLen = seedIn != null && seedOut != null && seedOut > seedIn
    ? (seedOut - seedIn)
    : dur * 0.35;
  const radius = Math.max(
    step * 4,
    Number(options.radius) || Math.min(0.35, Math.max(step * 8, seedLen * 0.12)),
  );

  let inLo;
  let inHi;
  let outLo;
  let outHi;
  let reason;

  if (seedIn != null && seedOut != null && seedOut > seedIn + step) {
    // Nudge both marks in a local window — frame-match near the user's seam.
    inLo = clamp(seedIn - radius, 0, dur - minLen);
    inHi = clamp(seedIn + radius, 0, dur - minLen);
    outLo = clamp(seedOut - radius, minLen, dur);
    outHi = clamp(seedOut + radius, minLen, dur);
    reason = 'Frame match near your In/Out marks';
  } else if (seedIn != null) {
    // Keep In nearly fixed; find the Out frame that best matches that pose.
    inLo = clamp(seedIn - radius * 0.5, 0, dur - minLen);
    inHi = clamp(seedIn + radius * 0.5, 0, dur - minLen);
    outLo = clamp(seedIn + minLen, minLen, dur);
    outHi = dur;
    reason = 'Frame match: best Out for your In mark';
  } else {
    // Keep Out nearly fixed; find the In frame that best matches.
    outLo = clamp(seedOut - radius * 0.5, minLen, dur);
    outHi = clamp(seedOut + radius * 0.5, minLen, dur);
    inLo = 0;
    inHi = clamp(seedOut - minLen, 0, dur - minLen);
    reason = 'Frame match: best In for your Out mark';
  }

  if (!(inHi >= inLo) || !(outHi >= outLo)) return null;

  const best = pickBestSeam(
    tracks,
    dur,
    inLo,
    inHi,
    outLo,
    outHi,
    minLen,
    step,
    { in: seedIn, out: seedOut },
  );
  if (!best) return null;

  let nextIn = clamp(snapFrame(best.in, fps), 0, dur);
  let nextOut = clamp(snapFrame(best.out, fps), 0, dur);
  if (!(nextOut > nextIn + step)) {
    nextIn = clamp(best.in, 0, dur);
    nextOut = clamp(best.out, 0, dur);
  }
  const finalSeam = scoreLoopSeam(tracks, dur, { start: nextIn, end: nextOut });
  return {
    in: Number(nextIn.toFixed(3)),
    out: Number(nextOut.toFixed(3)),
    score: Number.isFinite(finalSeam.score) ? finalSeam.score : best.score,
    grade: finalSeam.grade || best.grade,
    reason,
    window: null,
    mode: 'marks',
  };
}

/**
 * Search In/Out pairs for the best loop seam inside [searchStart, searchEnd].
 * Pass seedIn / seedOut to refine near the user's marks by pose/frame matching.
 * @returns {{
 *   in: number,
 *   out: number,
 *   score: number,
 *   grade: string,
 *   reason: string,
 *   window: { start: number, end: number }|null,
 *   mode?: 'auto'|'marks',
 * }|null}
 */
export function recommendLoopPoints(tracks, duration, options = {}) {
  const dur = Math.max(0, Number(duration) || 0);
  if (!Array.isArray(tracks) || !tracks.length || !(dur > MIN_LOOP_SEC)) return null;

  const seedIn = options.seedIn == null || !Number.isFinite(Number(options.seedIn))
    ? null
    : Number(options.seedIn);
  const seedOut = options.seedOut == null || !Number.isFinite(Number(options.seedOut))
    ? null
    : Number(options.seedOut);
  if (seedIn != null || seedOut != null) {
    return refineLoopPointsNearMarks(tracks, dur, { in: seedIn, out: seedOut }, options);
  }

  const speedProfile = sampleRootHorizontalSpeed(tracks, dur);
  const window = findSteadyLocomotionWindow(speedProfile, dur);

  let searchStart = 0;
  let searchEnd = dur;
  let reason = 'Best pose match across the clip';
  if (window) {
    searchStart = window.start;
    searchEnd = window.end;
    reason = 'Steady gait before end slowdown + best pose match';
  }

  const minLen = Math.max(
    MIN_LOOP_SEC,
    dur * MIN_LOOP_FRAC,
    Number(options.minLoopSec) || 0,
  );
  if (!(searchEnd > searchStart + minLen)) {
    searchStart = 0;
    searchEnd = dur;
    reason = 'Best pose match across the clip';
  }

  const step = Math.max(1 / 60, Number(options.step) || SEARCH_STEP);
  const pad = Math.max(0, dur * EDGE_PAD_FRAC);
  const inLo = searchStart;
  const inHi = Math.max(inLo, searchEnd - minLen);
  const outLoBase = searchStart + minLen;
  const outHi = searchEnd;

  let best = pickBestSeam(tracks, dur, inLo, inHi, outLoBase, outHi, minLen, step);

  // Also evaluate full 0↔end and window ends as discrete candidates.
  const discrete = [
    { in: 0, out: dur },
    window ? { in: window.start, out: window.end } : null,
    window ? { in: clamp(window.start + pad, 0, dur), out: clamp(window.end - pad * 0.25, 0, dur) } : null,
  ].filter(Boolean);

  for (const pair of discrete) {
    if (!(pair.out > pair.in + minLen * 0.5)) continue;
    const seam = scoreLoopSeam(tracks, dur, { start: pair.in, end: pair.out });
    if (!Number.isFinite(seam.score)) continue;
    const lengthBonus = ((pair.out - pair.in) / dur) * 0.008;
    const ranked = seam.score - lengthBonus;
    if (!best || ranked < best.ranked) {
      best = {
        ranked,
        in: pair.in,
        out: pair.out,
        score: seam.score,
        grade: seam.grade,
      };
      if (window && pair.in >= window.start - 1e-4 && pair.out <= window.end + 1e-4) {
        reason = 'Steady gait before end slowdown + best pose match';
      }
    }
  }

  if (!best) return null;

  return {
    in: Number(best.in.toFixed(3)),
    out: Number(best.out.toFixed(3)),
    score: best.score,
    grade: best.grade,
    reason,
    window: window
      ? { start: Number(window.start.toFixed(3)), end: Number(window.end.toFixed(3)) }
      : null,
    mode: 'auto',
  };
}
