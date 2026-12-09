/**
 * Engine-neutral root-motion helpers (no Three.js).
 * Shared by Animation library edits and Meshy preview strip.
 */

const ROOT_BONE_NAMES = new Set([
  'hips',
  'pelvis',
  'root',
  'armature',
  'hip',
]);

/**
 * True if a track path targets a typical locomotion root bone position.
 * Paths look like `Hips.position` / `mixamorigHips.position`.
 * @param {string} trackName
 */
export function isRootPositionTrack(trackName) {
  const name = String(trackName || '');
  const m = name.match(/^([^.]+)\.position$/);
  if (!m) return false;
  const bone = m[1].toLowerCase();
  if (ROOT_BONE_NAMES.has(bone)) return true;
  return /(hips|pelvis|root)$/i.test(m[1]);
}

/**
 * Lock root (Hips) XZ translation to the first key. Keeps Y. Other tracks unchanged.
 * @param {import('./animationClipSchema.js').AnimTrack[]} tracks
 * @returns {{ tracks: import('./animationClipSchema.js').AnimTrack[], changed: boolean }}
 */
export function stripRootMotionFromTracks(tracks) {
  if (!Array.isArray(tracks) || !tracks.length) {
    return { tracks: [], changed: false };
  }
  let changed = false;
  const next = tracks.map((track) => {
    if (!isRootPositionTrack(track.path) || track.valueType !== 'vector3') return track;
    const values = track.values;
    if (!values?.length || values.length % 3 !== 0) return track;
    const x0 = values[0];
    const z0 = values[2];
    const out = values.slice();
    for (let i = 0; i < out.length; i += 3) {
      out[i] = x0;
      out[i + 2] = z0;
    }
    changed = true;
    return {
      path: track.path,
      valueType: track.valueType,
      times: track.times.slice(),
      values: out,
    };
  });
  return { tracks: next, changed };
}
