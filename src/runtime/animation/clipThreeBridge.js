/**
 * Bridge: engine-neutral AnimationClipDoc tracks → THREE.AnimationClip.
 * Runtime twin of editor/animation/clipThreeBridge (Play NPCs must not import editor).
 */
import * as THREE from 'three';

const VALUE_TYPE_TO_THREE = {
  vector3: THREE.VectorKeyframeTrack,
  quaternion: THREE.QuaternionKeyframeTrack,
  number: THREE.NumberKeyframeTrack,
  bool: THREE.BooleanKeyframeTrack,
  color: THREE.ColorKeyframeTrack,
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
