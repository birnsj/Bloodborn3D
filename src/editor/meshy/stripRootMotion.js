import * as THREE from 'three';
import { isRootPositionTrack } from '../../animation/rootMotionTracks.js';

export { isRootPositionTrack };

/**
 * Clone a clip with root (Hips) XZ translation locked to the first key.
 * Keeps Y so vertical bob remains. Rotations/scales unchanged.
 * @param {THREE.AnimationClip} clip
 * @returns {THREE.AnimationClip}
 */
export function stripRootMotionFromClip(clip) {
  if (!clip?.tracks?.length) return clip;
  let changed = false;
  const tracks = clip.tracks.map((track) => {
    if (!isRootPositionTrack(track.name)) return track;
    const values = track.values;
    if (!values || values.length < 3 || values.length % 3 !== 0) return track;
    const next = track.clone();
    const out = next.values;
    const x0 = out[0];
    const z0 = out[2];
    for (let i = 0; i < out.length; i += 3) {
      out[i] = x0;
      out[i + 2] = z0;
    }
    changed = true;
    return next;
  });
  if (!changed) return clip;
  return new THREE.AnimationClip(
    `${clip.name}__noRoot`,
    clip.duration,
    tracks,
    clip.blendMode,
  );
}
