/**
 * Loop-seam quality from engine-neutral clip tracks (no Three.js).
 * Compares pose samples at the loop start vs end (0…duration, or In…Out when both set).
 */

import { sampleAnimTrackAt, strideForValueType } from './editAnimationClip.js';
import { isRootPositionTrack } from './rootMotionTracks.js';

export const LOOP_SEAM_GRADES = Object.freeze(['good', 'fair', 'poor', 'unknown']);

/**
 * @param {number} score 0 = perfect match, higher = worse
 * @returns {'good'|'fair'|'poor'|'unknown'}
 */
export function gradeLoopSeamScore(score) {
  if (!Number.isFinite(score)) return 'unknown';
  if (score <= 0.04) return 'good';
  if (score <= 0.12) return 'fair';
  return 'poor';
}

function trackWeight(track) {
  if (isRootPositionTrack(track.path)) return 3;
  if (/\.quaternion$/i.test(track.path) && /(hips|pelvis|spine|root)/i.test(track.path)) {
    return 2;
  }
  if (/\.quaternion$/i.test(track.path)) return 1.25;
  if (/\.position$/i.test(track.path)) return 1;
  return 0.5;
}

function sampleDistance(track, a, b) {
  if (!a || !b || a.length !== b.length) return null;
  const stride = strideForValueType(track.valueType);
  if (a.length !== stride) return null;

  if (track.valueType === 'quaternion') {
    let dot = 0;
    for (let i = 0; i < 4; i += 1) dot += a[i] * b[i];
    // Shortest arc: quats q and -q are the same orientation
    const d = Math.min(Math.abs(dot), 1);
    return 1 - d;
  }

  let sum = 0;
  for (let i = 0; i < stride; i += 1) {
    const d = a[i] - b[i];
    sum += d * d;
  }
  const mag = Math.sqrt(sum);
  // Soft normalize so large world moves don't dominate forever
  let ref = 0;
  for (let i = 0; i < stride; i += 1) {
    ref += Math.abs(a[i]) + Math.abs(b[i]);
  }
  return mag / (1 + ref * 0.25);
}

/**
 * @param {import('./animationClipSchema.js').AnimTrack[]} tracks
 * @param {number} duration
 * @param {{ start?: number|null, end?: number|null }} [range]
 * @returns {{
 *   score: number,
 *   grade: 'good'|'fair'|'poor'|'unknown',
 *   start: number,
 *   end: number,
 *   trackCount: number,
 *   label: string,
 * }}
 */
export function scoreLoopSeam(tracks, duration, range = {}) {
  const dur = Math.max(0, Number(duration) || 0);
  let start = Number(range.start);
  let end = Number(range.end);
  const hasRange = Number.isFinite(start) && Number.isFinite(end) && end > start + 1e-4;
  if (!hasRange) {
    start = 0;
    end = dur;
  }
  if (!(end > start + 1e-4) || !Array.isArray(tracks) || !tracks.length) {
    return {
      score: Number.NaN,
      grade: 'unknown',
      start: 0,
      end: dur,
      trackCount: 0,
      label: 'Loop seam: —',
    };
  }

  let weighted = 0;
  let weightSum = 0;
  let used = 0;
  for (const track of tracks) {
    if (!track?.times?.length || !track?.values?.length) continue;
    const a = sampleAnimTrackAt(track, start);
    const b = sampleAnimTrackAt(track, end);
    const dist = sampleDistance(track, a, b);
    if (dist == null || !Number.isFinite(dist)) continue;
    const w = trackWeight(track);
    weighted += dist * w;
    weightSum += w;
    used += 1;
  }

  if (!used || !(weightSum > 0)) {
    return {
      score: Number.NaN,
      grade: 'unknown',
      start,
      end,
      trackCount: 0,
      label: 'Loop seam: —',
    };
  }

  const score = weighted / weightSum;
  const grade = gradeLoopSeamScore(score);
  const gradeWord = grade === 'good' ? 'Good' : grade === 'fair' ? 'Fair' : 'Poor';
  const where = hasRange ? 'In↔Out' : '0↔end';
  return {
    score,
    grade,
    start,
    end,
    trackCount: used,
    label: `Loop seam: ${gradeWord} (${where})`,
  };
}
