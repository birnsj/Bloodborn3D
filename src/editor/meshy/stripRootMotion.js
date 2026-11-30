import * as THREE from 'three';

const ROOT_BONE_NAMES = new Set([
  'hips',
  'pelvis',
  'root',
  'armature',
  'hip',
]);

/**
 * True if a track name targets a typical locomotion root bone position.
 * Three.js GLTF tracks look like `Hips.position`.
 * @param {string} trackName
 */
export function isRootPositionTrack(trackName) {
  const name = String(trackName || '');
  const m = name.match(/^([^.]+)\.position$/);
  if (!m) return false;
  const bone = m[1].toLowerCase();
  if (ROOT_BONE_NAMES.has(bone)) return true;
  // mixamorigHips / Char:Hips / Armature|Hips style
  return /(hips|pelvis|root)$/i.test(m[1]);
}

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
