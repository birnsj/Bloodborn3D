/**
 * Bridge: engine-neutral AnimationClipDoc tracks ↔ THREE.AnimationClip.
 * Lives in editor (Three.js allowed). Runtime can get a twin later for Play.
 */
import * as THREE from 'three';

const VALUE_TYPE_TO_THREE = {
  vector3: THREE.VectorKeyframeTrack,
  quaternion: THREE.QuaternionKeyframeTrack,
  number: THREE.NumberKeyframeTrack,
  bool: THREE.BooleanKeyframeTrack,
  color: THREE.ColorKeyframeTrack,
};

const THREE_TYPE_TO_VALUE = {
  vector: 'vector3',
  quaternion: 'quaternion',
  number: 'number',
  bool: 'bool',
  color: 'color',
};

/**
 * @param {import('../../animation/animationClipSchema.js').AnimationClipDoc} doc
 * @returns {THREE.AnimationClip|null}
 */
export function animationDocToThreeClip(doc) {
  if (!doc?.tracks?.length) return null;
  const tracks = [];
  for (const t of doc.tracks) {
    const Ctor = VALUE_TYPE_TO_THREE[t.valueType];
    if (!Ctor) continue;
    tracks.push(new Ctor(t.path, t.times, t.values));
  }
  if (!tracks.length) return null;
  const name = doc.id ? `Library/${doc.id}` : String(doc.name || 'clip');
  return new THREE.AnimationClip(name, doc.duration || -1, tracks);
}

/**
 * Seek a clip action, including while paused or at clip end.
 * mixer.setTime zeros actions and a paused action does not advance, so the
 * preview would snap back to 0. LoopRepeat setTime(duration) also wraps to 0.
 */
export function seekClipAction(mixer, action, time) {
  if (!mixer || !action || !Number.isFinite(time)) return;
  const paused = action.paused;
  const enabled = action.enabled;
  action.enabled = true;
  action.paused = false;
  action.time = Math.max(0, time);
  mixer.update(0);
  action.paused = paused;
  action.enabled = enabled;
}

/**
 * @param {THREE.AnimationClip} clip
 * @returns {{ name: string, duration: number, tracks: object[] }|null}
 */
export function threeClipToTrackPayload(clip) {
  if (!clip?.tracks?.length) return null;
  const json = clip.toJSON();
  const tracks = (json.tracks || []).map((t) => {
    const valueType = THREE_TYPE_TO_VALUE[t.type] || null;
    if (!valueType) return null;
    return {
      path: String(t.name || ''),
      valueType,
      times: Array.from(t.times || []),
      values: Array.from(t.values || []),
    };
  }).filter((t) => t?.path && t.times.length && t.values.length);
  if (!tracks.length) return null;
  return {
    name: String(clip.name || json.name || 'clip'),
    duration: Number.isFinite(clip.duration) ? clip.duration : Number(json.duration) || 0,
    tracks,
  };
}
